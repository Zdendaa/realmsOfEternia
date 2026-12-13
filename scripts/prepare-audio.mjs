/**
 * Cuts, levels and encodes one sound for the game (docs/sounds-orcs-air-plan.md): no ffmpeg needed, only
 * macOS's afconvert.
 *
 *   node scripts/prepare-audio.mjs <in> <out.m4a> [--from s] [--to s] [--peak dB] [--fade ms] [--bitrate bps]
 *   node scripts/prepare-audio.mjs <in> --scan        print the loud stretches (to find one call in a long file)
 *
 * The file is downmixed to mono, cut to from..to (seconds), faded in and out (default 8 ms in, 30 ms out),
 * scaled so that its peak is `--peak` dBFS (default -1), or with `--rms dB` so that its loudness (RMS) is that, with a
 * soft limiter keeping peaks under -1 dBFS (speech is peaky), cut at both ends where it falls below -50 dBFS
 * with `--trim`, made a seamless loop with `--loop --xfade s`, and encoded as AAC (default 64 kbit/s), the format of the
 * game's voice lines. What is done goes into the manifest's `edits` text.
 */
/* global process, console, Buffer */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [input, out, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? Number(rest[i + 1]) : fallback;
};
const scan = out === '--scan' || rest.includes('--scan');
if (!input) throw new Error('usage: prepare-audio.mjs <in> <out.m4a> [options]');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roe-audio-'));
const wavIn = path.join(tmp, 'in.wav');
execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', input, wavIn]);

/** Reads a 16-bit PCM WAV into mono floats. */
function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12;
  let fmt;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12) };
    if (id === 'data') {
      const frames = Math.floor(size / 2 / fmt.ch);
      const mono = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let s = 0;
        for (let c = 0; c < fmt.ch; c++) s += b.readInt16LE(p + 8 + (i * fmt.ch + c) * 2);
        mono[i] = s / fmt.ch / 32768;
      }
      return { rate: fmt.rate, samples: mono };
    }
    p += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}

const { rate, samples } = readWav(wavIn);

if (scan) {
  const win = Math.round(rate * 0.1);
  let line = '';
  for (let i = 0; i + win <= samples.length; i += win) {
    let sum = 0;
    for (let j = i; j < i + win; j++) sum += samples[j] ** 2;
    const db = 10 * Math.log10(sum / win + 1e-12);
    line += `${(i / rate).toFixed(1)}s:${db.toFixed(0)} `;
  }
  console.log(`${(samples.length / rate).toFixed(2)} s, rate ${rate}\n${line}`);
  fs.rmSync(tmp, { recursive: true });
  process.exit(0);
}

const from = Math.max(0, Math.round(flag('from', 0) * rate));
const to = Math.min(samples.length, Math.round(flag('to', samples.length / rate) * rate));
let cut = samples.slice(from, to);
if (rest.includes('--trim')) {
  const quiet = 10 ** (-50 / 20);
  let a = 0;
  let b = cut.length;
  while (a < b && Math.abs(cut[a]) < quiet) a++;
  while (b > a && Math.abs(cut[b - 1]) < quiet) b--;
  cut = cut.slice(
    Math.max(0, a - Math.round(rate * 0.01)),
    Math.min(cut.length, b + Math.round(rate * 0.05)),
  );
}
if (rest.includes('--loop')) {
  // A seamless loop: the last `--xfade` seconds are mixed (equal power) into the start and dropped, and one
  // second of the loop is wrapped on each side (the AAC encoder's padding stays outside the loop).
  const x = Math.round(flag('xfade', 1) * rate);
  const body = cut.slice(0, cut.length - x);
  for (let i = 0; i < x; i++) {
    const t = i / x;
    body[i] =
      cut[i] * Math.sin((t * Math.PI) / 2) + cut[cut.length - x + i] * Math.cos((t * Math.PI) / 2);
  }
  const wrap = Math.min(rate, body.length);
  const looped = new Float32Array(body.length + 2 * wrap);
  looped.set(body.slice(body.length - wrap), 0);
  looped.set(body, wrap);
  looped.set(body.slice(0, wrap), wrap + body.length);
  cut = looped;
  console.log(`loop: start ${wrap / rate} s, end ${(wrap + body.length) / rate} s`);
} else {
  const fadeIn = Math.round((flag('fade-in', 8) / 1000) * rate);
  const fadeOut = Math.round((flag('fade', 30) / 1000) * rate);
  for (let i = 0; i < Math.min(fadeIn, cut.length); i++) cut[i] *= i / fadeIn;
  for (let i = 0; i < Math.min(fadeOut, cut.length); i++) cut[cut.length - 1 - i] *= i / fadeOut;
}
let peak = 0;
for (const s of cut) peak = Math.max(peak, Math.abs(s));
const targetRms = rest.includes('--rms') ? flag('rms', -20) : null;
let rms = 0;
for (const s of cut) rms += s * s;
rms = Math.sqrt(rms / Math.max(1, cut.length));
const scale =
  targetRms !== null
    ? 10 ** (targetRms / 20) / Math.max(rms, 1e-6)
    : peak > 0
      ? 10 ** (flag('peak', -1) / 20) / peak
      : 1;
// Soft knee at 0.5, ceiling -1 dBFS.
const limit = (x) => {
  const m = Math.abs(x);
  if (targetRms === null || m <= 0.5) return x;
  return Math.sign(x) * (0.5 + 0.39 * Math.tanh((m - 0.5) / 0.39));
};

const data = Buffer.alloc(cut.length * 2);
cut.forEach((s, i) =>
  data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, limit(s * scale))) * 32767), i * 2),
);
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + data.length, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(1, 22);
head.writeUInt32LE(rate, 24);
head.writeUInt32LE(rate * 2, 28);
head.writeUInt16LE(2, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(data.length, 40);
const wavOut = path.join(tmp, 'out.wav');
fs.writeFileSync(wavOut, Buffer.concat([head, data]));

fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync('afconvert', [
  '-f',
  'm4af',
  '-d',
  'aac',
  '-b',
  String(flag('bitrate', 64000)),
  '-s',
  '3',
  wavOut,
  out,
]);
fs.rmSync(tmp, { recursive: true });
console.log(
  `${out}: ${(cut.length / rate).toFixed(2)} s, gain ${(20 * Math.log10(scale)).toFixed(1)} dB, ${fs.statSync(out).size} bytes`,
);
