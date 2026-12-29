import {
  SOUND_FILES,
  SOUND_ROOT,
  SOUNDS,
  type SoundCategory,
  type SoundDefinition,
  type SoundFileId,
  type SoundId,
} from '@roe/game-data';
import { fileUrl } from '../assets/fileUrl';
import { useAudioSettings, type VolumeChannel } from '../state/audioSettings';
import { anywhereKey, cooldownKey, selectSound, type PlayingVoice } from './mix/select';
import { dbToGain, GAIN_JITTER_DB, jitter, pickVariant, PITCH_JITTER } from './mix/variation';

/**
 * The Web Audio side: the context and its unlocking, the volume buses, loading and
 * playing. Which sounds may play is decided by `mix/` (no Web Audio there). Nothing
 * happens before `initAudio`, and no failure here ever reaches the game.
 */

type BusId = VolumeChannel | SoundCategory;

/** Each bus and what it feeds; parents come before their children. */
const BUS_PARENTS: readonly [BusId, BusId | null][] = [
  ['master', null],
  ['music', 'master'],
  ['ambient', 'master'],
  ['effects', 'master'],
  ['voice', 'master'],
  ['alerts', 'master'],
  ['ui', 'master'],
  ['combat', 'effects'],
  ['work', 'effects'],
  ['world', 'effects'],
];

/** How quickly a volume change or a replaced voice fades (seconds). */
const FADE = 0.02;

interface Voice extends PlayingVoice {
  /** One, or one per strike of the sound’s pattern. */
  sources: AudioBufferSourceNode[];
  output: GainNode;
}

/** How one play differs from the sound's definition (sounds in the world). */
export interface PlayOptions {
  /** On top of the sound's volume: distance and merging. */
  gain?: number;
  /** −1 left … 1 right. */
  pan?: number;
  /** Seconds from now. */
  delay?: number;
  /** Where it plays: the cooldown counts per spot. */
  place?: string;
}

interface Engine {
  context: AudioContext;
  buses: Map<BusId, GainNode>;
  analyser: AnalyserNode;
  buffers: Map<SoundFileId, AudioBuffer>;
}

let engine: Engine | null = null;
let initialized = false;
let voices: Voice[] = [];
let nextVoiceId = 1;
let requests = 0;
interface LoopState {
  /** How much of the sound's volume it is meant to play at, 0–1. */
  level: number;
  /** Its nodes and its gain at full level; null while the file is still loading. */
  playing: { source: AudioBufferSourceNode; output: GainNode; full: number } | null;
}
const loops = new Map<SoundId, LoopState>();
/** How long a loop takes to fade in, and out (seconds). */
const LOOP_FADE = 1.5;
/** The latest requests, played or not (for the browser checks). */
const recent: SoundId[] = [];
const RECENT_LIMIT = 20;
/** The most voices each category has had at once (for the browser checks). */
const mostAtOnce: Partial<Record<SoundCategory, number>> = {};
/** How often each sound has started (for the browser checks). */
const startedBySound: Partial<Record<SoundId, number>> = {};
const lastStarted = new Map<string, number>();
const lastVariant = new Map<SoundId, number>();
const statusListeners = new Set<() => void>();

const counters = {
  started: 0,
  stolen: 0,
  cooldown: 0,
  limit: 0,
  muted: 0,
  notReady: 0,
};

export type AudioStatus = 'unavailable' | 'locked' | 'running';

let unlocked = false;
export const audioStatus = (): AudioStatus =>
  !engine ? 'unavailable' : unlocked ? 'running' : 'locked';

export function subscribeAudioStatus(listener: () => void) {
  statusListeners.add(listener);
  return () => void statusListeners.delete(listener);
}

const notify = () => statusListeners.forEach((listener) => listener());

const warn = (message: string, error: unknown) => {
  if (import.meta.env.DEV) console.warn(`[audio] ${message}`, error);
};

/** A slider position as gain: squared, so the lower half isn't all "nearly full". */
const sliderGain = (value: number) => value * value;

/** What is left of each channel while the game is paused; the interface stays as it is. */
const HUSHED: Partial<Record<VolumeChannel, number>> = {
  effects: 0,
  ambient: 0,
  voice: 0,
  alerts: 0,
  music: 0.35,
};
/** How quickly a pause quietens the game, and the game comes back (seconds). */
const HUSH_FADE = 0.15;
let hushed = false;

/** Silences the world and lowers the music (a paused game), or brings them back. */
export function setHushed(value: boolean): void {
  hushed = value;
  applyVolumes(HUSH_FADE);
}

function applyVolumes(fade = FADE) {
  if (!engine) return;
  const { volumes, muted } = useAudioSettings.getState();
  const now = engine.context.currentTime;
  for (const [channel, value] of Object.entries(volumes) as [VolumeChannel, number][]) {
    const share = hushed ? (HUSHED[channel] ?? 1) : 1;
    const gain = channel === 'master' && muted ? 0 : sliderGain(value) * share;
    engine.buses.get(channel)?.gain.setTargetAtTime(gain, now, fade);
  }
}

function createEngine(): Engine {
  const context = new AudioContext({ latencyHint: 'interactive' });
  // Keeps many sounds at once from clipping.
  const compressor = new DynamicsCompressorNode(context, { threshold: -12, ratio: 4 });
  const analyser = new AnalyserNode(context, { fftSize: 2048 });
  compressor.connect(analyser).connect(context.destination);
  const buses = new Map<BusId, GainNode>();
  for (const [id, parent] of BUS_PARENTS) {
    const bus = new GainNode(context);
    bus.connect(parent ? (buses.get(parent) as GainNode) : compressor);
    buses.set(id, bus);
  }
  return { context, buses, analyser, buffers: new Map() };
}

/** Decoding works while the context is still locked, so the first click has sound. */
async function loadSounds(target: Engine) {
  const files = new Set<SoundFileId>(Object.values(SOUNDS).flatMap((s) => [...s.files]));
  await Promise.all(
    [...files].map(async (file) => {
      try {
        const response = await fetch(fileUrl(`${SOUND_ROOT}/${file}`));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const buffer = await target.context.decodeAudioData(await response.arrayBuffer());
        target.buffers.set(file, buffer);
        beginLoops(target);
      } catch (error) {
        // That sound stays silent.
        warn(`could not load ${file}`, error);
      }
    }),
  );
}

const hiddenAndSilenced = () => document.hidden && useAudioSettings.getState().muteWhenHidden;

/**
 * Browsers keep audio suspended until the player clicks or presses a key; iOS counts the
 * end of a tap, not its start. It can also interrupt the context later (a call, another
 * app), so the listeners stay.
 */
function listenForUnlock(target: Engine) {
  const events = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;
  const done = () => {
    if (unlocked || target.context.state !== 'running') return;
    unlocked = true;
    notify();
  };
  const attempt = () => {
    if (target.context.state === 'running' || hiddenAndSilenced()) return done();
    target.context.resume().then(done, (error: unknown) => warn('could not start', error));
  };
  for (const event of events) window.addEventListener(event, attempt, true);
  target.context.addEventListener('statechange', done);
  // Some browsers allow sound at once (the site has been used before).
  done();
}

/**
 * iOS silences Web Audio with the ringer switch unless the page says it plays media. A
 * muted game says otherwise, so it doesn't stop the player's own music.
 */
function claimAudioSession() {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (!session) return;
  const { muted, volumes } = useAudioSettings.getState();
  session.type = muted || volumes.master === 0 ? 'ambient' : 'playback';
}

/** Starts the audio system, once per page. */
export function initAudio(): void {
  if (initialized) return;
  initialized = true;
  try {
    engine = createEngine();
  } catch (error) {
    warn('Web Audio is not available', error);
    return;
  }
  const target = engine;
  applyVolumes();
  claimAudioSession();
  useAudioSettings.subscribe(() => {
    applyVolumes();
    claimAudioSession();
  });
  document.addEventListener('visibilitychange', () => {
    if (!unlocked) return;
    const change = hiddenAndSilenced() ? target.context.suspend() : target.context.resume();
    change.catch((error: unknown) => warn('could not suspend or resume', error));
  });
  listenForUnlock(target);
  void loadSounds(target);
  notify();
}

function stopVoice(voice: Voice, context: AudioContext) {
  voices = voices.filter((v) => v !== voice);
  voice.output.gain.setTargetAtTime(0, context.currentTime, FADE / 3);
  for (const source of voice.sources) source.stop(context.currentTime + FADE);
}

/**
 * Asks for a sound. It plays now or not at all: never queued, so nothing plays late.
 * Returns whether it started.
 */
export function playSound(sound: SoundId, options: PlayOptions = {}): boolean {
  requests++;
  recent.push(sound);
  if (recent.length > RECENT_LIMIT) recent.shift();
  if (!engine || engine.context.state !== 'running') {
    counters.notReady++;
    return false;
  }
  if (useAudioSettings.getState().muted) {
    counters.muted++;
    return false;
  }
  const definition: SoundDefinition<SoundFileId> = SOUNDS[sound];
  const { files } = definition;
  // Nothing recorded for it (a list of voice lines may be empty).
  if (files.length === 0) return false;
  const variant = pickVariant(files.length, lastVariant.get(sound), Math.random());
  const file = files[variant] as SoundFileId;
  const buffer = engine.buffers.get(file);
  if (!buffer) {
    counters.notReady++;
    return false;
  }
  const { gain: heard = 1, pan = 0, delay = 0, place } = options;
  const request = {
    sound,
    definition,
    gain: definition.volume * heard,
    ...(place === undefined ? {} : { place }),
  };
  const now = performance.now();
  const decision = selectSound(request, now, voices, lastStarted);
  if (!decision.play) {
    counters[decision.reason]++;
    return false;
  }
  const { context } = engine;
  const replaced = voices.find((v) => v.id === decision.steal);
  if (replaced) {
    stopVoice(replaced, context);
    counters.stolen++;
  }

  // Repeated sounds wander a little in pitch and loudness: anything with variants, and
  // what is done in the world, even from a single recording. Never a pattern: an alert
  // sounds the same each time.
  const inWorld = ['combat', 'work', 'world'].includes(definition.category);
  // Nor a voice: speech at another pitch is another speaker.
  const varies =
    !definition.pattern && definition.category !== 'voice' && (files.length > 1 || inWorld);
  const gainDb = SOUND_FILES[file].gainDb + (varies ? jitter(GAIN_JITTER_DB, Math.random()) : 0);
  const wander = varies ? 1 + jitter(PITCH_JITTER, Math.random()) : 1;
  const strikes = definition.pattern ?? [{ at: 0, rate: 1 }];
  const sources = strikes.map(
    ({ rate }) => new AudioBufferSourceNode(context, { buffer, playbackRate: rate * wander }),
  );
  const output = new GainNode(context, { gain: request.gain * dbToGain(gainDb) });
  const bus = engine.buses.get(definition.category) as GainNode;
  for (const source of sources) source.connect(output);
  const panner = pan === 0 ? null : new StereoPannerNode(context, { pan });
  if (panner) output.connect(panner).connect(bus);
  else output.connect(bus);
  const voice: Voice = {
    id: nextVoiceId++,
    sound,
    category: definition.category,
    priority: definition.priority,
    gain: request.gain,
    sources,
    output,
  };
  let sounding = sources.length;
  for (const source of sources) {
    source.onended = () => {
      if (--sounding > 0) return;
      voices = voices.filter((v) => v !== voice);
      output.disconnect();
      panner?.disconnect();
    };
  }
  voices.push(voice);
  lastStarted.set(cooldownKey(request), now);
  lastStarted.set(anywhereKey(sound), now);
  lastVariant.set(sound, variant);
  strikes.forEach(({ at }, i) => sources[i]?.start(context.currentTime + delay + at));
  counters.started++;
  startedBySound[sound] = (startedBySound[sound] ?? 0) + 1;
  const { category } = definition;
  const atOnce = voices.filter((v) => v.category === category).length;
  mostAtOnce[category] = Math.max(mostAtOnce[category] ?? 0, atOnce);
  return true;
}

/** Moves a gain smoothly toward `value`, most of the way within `seconds`. */
const glide = (gain: AudioParam, value: number, context: AudioContext, seconds: number) =>
  gain.setTargetAtTime(value, context.currentTime, seconds / 3);

/** Starts every loop that is wanted, not yet running and loaded. */
function beginLoops({ context, buses, buffers }: Engine) {
  for (const [sound, loop] of loops) {
    const definition: SoundDefinition<SoundFileId> = SOUNDS[sound];
    const [file] = definition.files;
    const buffer = file && buffers.get(file);
    if (loop.playing || !file || !buffer || !definition.loop) continue;
    const source = new AudioBufferSourceNode(context, {
      buffer,
      loop: true,
      loopStart: definition.loop.start,
      loopEnd: definition.loop.end,
    });
    const output = new GainNode(context, { gain: 0 });
    const full = definition.volume * dbToGain(SOUND_FILES[file].gainDb);
    glide(output.gain, full * loop.level, context, LOOP_FADE);
    source.connect(output).connect(buses.get(definition.category) as GainNode);
    source.onended = () => output.disconnect();
    source.start(0, definition.loop.start);
    loop.playing = { source, output, full };
  }
}

export interface Loop {
  /** Plays at this share of the sound's volume (0–1), getting there over `seconds`. */
  setLevel: (level: number, seconds: number) => void;
  stop: () => void;
}

/**
 * Keeps a looping sound playing until stopped. Unlike a one-shot it isn't dropped when
 * asked for too early: it starts once its file has loaded, and is heard once the
 * browser allows audio. It takes no voice from the limits, and one at level 0 runs on
 * silently, ready to come back.
 */
export function startLoop(sound: SoundId, level = 1): Loop {
  const loop: LoopState = loops.get(sound) ?? { level, playing: null };
  loops.set(sound, loop);
  if (engine) beginLoops(engine);
  return {
    setLevel(value, seconds) {
      // Small steps are skipped, but silence is always reached exactly.
      if (value === loop.level || (value > 0 && Math.abs(value - loop.level) < 0.01)) return;
      loop.level = value;
      if (engine && loop.playing) {
        const { output, full } = loop.playing;
        glide(output.gain, full * value, engine.context, seconds);
      }
    },
    stop() {
      if (loops.get(sound) !== loop) return;
      loops.delete(sound);
      if (!engine || !loop.playing) return;
      const { source, output } = loop.playing;
      glide(output.gain, 0, engine.context, LOOP_FADE);
      source.stop(engine.context.currentTime + LOOP_FADE);
    },
  };
}

/** A category's bus, for what feeds Web Audio itself (music). Null before `initAudio`. */
export const audioOutput = (category: SoundCategory) => {
  const bus = engine?.buses.get(category);
  return engine && bus ? { context: engine.context, bus } : null;
};

/** How many sounds have been asked for, played or not. */
export const soundRequests = () => requests;

/** For the browser checks: what the engine has done and what is going on now. */
export function audioDebug() {
  let peak = 0;
  if (engine) {
    const samples = new Float32Array(engine.analyser.fftSize);
    engine.analyser.getFloatTimeDomainData(samples);
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  }
  return {
    status: audioStatus(),
    context: engine?.context.state ?? null,
    loaded: engine?.buffers.size ?? 0,
    playing: voices.length,
    /** The loops running now. */
    loops: [...loops].filter(([, loop]) => loop.playing).map(([sound]) => sound),
    /** Each running loop's gain right now, as a share of its full volume. */
    loopGains: Object.fromEntries(
      [...loops].flatMap(([sound, { playing }]) =>
        playing ? [[sound, +(playing.output.gain.value / playing.full).toFixed(3)]] : [],
      ),
    ),
    requests,
    recent: [...recent],
    mostAtOnce: { ...mostAtOnce },
    startedBySound: { ...startedBySound },
    /** The loudest sample of what goes to the speakers right now. */
    peak,
    ...counters,
  };
}
