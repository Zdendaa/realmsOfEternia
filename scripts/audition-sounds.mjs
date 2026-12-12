/**
 * The audition page for the Orcs', Wyvern's and cave's sounds (docs/sounds-orcs-air-plan.md, S2.0).
 *
 *   node scripts/audition-sounds.mjs            serve the page at http://localhost:8123/audition-orcs.html
 *   node scripts/audition-sounds.mjs --measure  measure every candidate in headless Chrome and write
 *                                               docs/audition-orcs-measurements.md (no sound is played)
 *
 * The candidates are files in the gitignored assets-incoming/audio/ (packs already in use, and the CC0 packs
 * found for the missing sounds: assets-incoming/audio/found/<page>/SOURCE.txt says where each is from and what
 * licence its page showed). The page decodes each file in the browser and measures it (peak, loudness, the share of
 * the energy above 4 kHz, whether one tone rings), so "pingy" or clipped files are marked before you listen.
 * Nothing here ships: the picks you send are wired in step S2.1 and later.
 */
/* global process, console, setTimeout, URL */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)), 'assets-incoming/audio');
const PORT = 8123;
const AUDIO = /\.(wav|ogg|mp3|flac)$/i;

const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.name.startsWith('.') || e.name === '__MACOSX') return [];
        return e.isDirectory() ? walk(p) : AUDIO.test(e.name) ? [p] : [];
      })
    : [];
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
/** Files under `dir` (relative to ROOT) whose path matches `re`. */
const pick = (dir, re) =>
  walk(path.join(ROOT, dir))
    .map(rel)
    .filter((f) => re.test(f))
    .sort();
const OGA80 = 'opengameart/80-CC0-RPG-SFX';
const OGA80_2 = 'found/80-cc0-creture-sfx-2/unzipped';
const ORC = 'found/orc-voice/unzipped';
const KEN_IMPACT = 'kenney/impact-sounds';

/** need id → what it is, the trigger, and the candidates. */
const GROUPS = [
  {
    id: 'V',
    title: 'Orc voices: grunts for selection and orders (Peon, Grunt, Axethrower, Brute, heroes)',
    note: 'Orc voice by Tim Rockk (CC0 on its page): real orc grunts and growls, plus spoken lines. The creature growls of the packs we already use come after, for comparison. Pick 3 to 4 voices; say which unit each is for (small, mid, big, heroes).',
    files: [
      ...pick(ORC, /ORC (GRUNT|GROWL|FIGHT|DIES|LAUGH)/i),
      ...pick(OGA80, /creature_(monster|misc|hurt)/),
      ...pick(OGA80_2, /(grunt|monster)_/),
      ...pick('found/monster-sound-effects-pack/unzipped/monster_sfx_pack', /monster-\d+\.wav/),
    ],
  },
  {
    id: 'Q',
    title:
      "Orc spoken lines (optional: orders and answers as speech, like the Humans' voice lines)",
    note: 'Whole phrases by the same pack: "orcs we march", "keep charging", "ORCS WAIT"... Only if you want spoken Orcs; otherwise grunts alone.',
    files: pick(
      ORC,
      /(march|charging|wait|fight|battle|retreat|victory|leave no|die human|expected|that all|mercy|tomorrow|look at)/i,
    ).filter((f) => !/GRUNT|GROWL|DIES|LAUGH/i.test(f)),
  },
  {
    id: 'H',
    title: 'War horn (an army marches out, an attack starts)',
    note: '"War Horns" by Eldritch Grim and "Their Coming" by StumpyStrust, both CC0 on their pages. The long ones can be trimmed to one call.',
    files: [
      ...pick('found/war-horns', /\.wav$/),
      ...pick('found/their-coming-generic-horn-sound', /ogg$/),
    ],
  },
  {
    id: 'W',
    title: "Roar and howl (War Cry, Bloodlust, the dragon's roar, the Wyvern's screech)",
    note: "Need three clearly different ones for the Warchief's War Cry, Bloodlust and the cave dragon, and a high screech for the Wyvern.",
    files: [
      ...pick(OGA80, /creature_roar/),
      ...pick(OGA80_2, /(roar|attack)_/),
      ...pick(OGA80, /creature_monster/),
    ],
  },
  {
    id: 'S',
    title: 'Ground slam (Stomp)',
    note: "Heavy impacts; the catapult's rock landing is the sound the game already has for a heavy hit.",
    files: [
      ...pick(KEN_IMPACT, /impact(Plate|Punch|Soft)_heavy/),
      ...pick(OGA80, /item_stone|stones_/),
      ...pick(OGA80_2, /stomp/),
    ],
  },
  {
    id: 'L',
    title: 'Lightning (Shaman)',
    note: 'Electricity Game Sound Pack by faxcorp (CC0 on its page): zaps and cracks. Only a short sharp crack will do; the loops are for other things.',
    files: pick('found/150369', /(hit|snaploop|powerup|teleport|death|charge|turbo|shield)/i),
  },
  {
    id: 'X',
    title: 'Whisper (Hex, a dark whisper)',
    note: 'Ghost breath (qubodup, CC0) and the Ghost and Lich voice pack (Sorth, CC0), and the Magic Spell SFX by JaggedStone (CC0).',
    files: [
      ...pick('found/ghost-breath', /./),
      ...pick('found/ghost-voice-pack', /./),
      ...pick('found/magic-spell-sfx', /./),
    ],
  },
  {
    id: 'C',
    title: 'Soft chime (Spirit Heal)',
    note: "Kenney interface sounds (CC0), already part of the game's interface sounds.",
    files: [
      ...pick('kenney/interface-sounds', /(confirmation_|glass_00[1-4]|bong_001|maximize_001)/),
    ],
  },
  {
    id: 'T',
    title: 'Axe throw (Axethrower, wild orc thrower)',
    note: "Whooshes; the hit is the game's blade hit. A throw needs a short whoosh.",
    files: [
      ...pick('opengameart/rpg_sound_pack', /battle\/swing/),
      ...pick(OGA80, /blade_/),
      ...pick('kenney/rpg-audio', /drawKnife/),
    ],
  },
  {
    id: 'D',
    title: 'Drums (Warcamp)',
    note: 'Horde War Drums by William Hector and Prehistoric Drum Loop by hornpipe2 (both CC0 on their pages); loops.',
    files: [
      ...pick('found/horde-war-drums-loop', /./),
      ...pick('found/prehistoric-drum-loop', /./),
    ],
  },
  {
    id: 'B',
    title: 'Boar grunt (Boar Pen, Burrow)',
    note: 'No pack has an obvious boar; these animal-like growls and snorts are the best guesses. Say "download" if none sounds like a boar.',
    files: [
      ...pick(OGA80, /creature_misc/),
      ...pick(OGA80_2, /(snore|misc|grunt)_/),
      ...pick('found/monster-sound-effects-pack/unzipped/monster_sfx_pack', /monster-\d+\.wav/),
    ],
  },
  {
    id: 'G',
    title: 'Wing beats (the Wyvern in flight, a loopable layer)',
    note: 'Large Wings Flap by AntumDeluge (CC0 on its page): three flaps.',
    files: pick('found/large-wings-flap', /\.ogg$/),
  },
  {
    id: 'K',
    title: 'Cave ambience loop and tremor rumble',
    note: 'Dark Cavern Ambient (Paul Wortmann) and Loopable Dungeon Ambience (JaggedStone), both CC0 on their pages. The rumble: heavy stones from the packs in use.',
    files: [
      ...pick('found/dark-cavern-ambient', /./),
      ...pick('found/loopable-dungeon-ambience', /./),
      ...pick(OGA80, /stones_/),
    ],
  },
  {
    id: 'Z',
    title: 'Dragon death / Wyvern death',
    note: 'Death sounds of the creature packs.',
    files: [...pick(OGA80, /creature_die/), ...pick(OGA80_2, /die_/)],
  },
];
for (const g of GROUPS)
  g.files = [...new Set(g.files)].filter((f) => fs.existsSync(path.join(ROOT, f)));

const PAGE = `<!doctype html><meta charset="utf-8"><title>Orc, Wyvern and cave sounds: audition</title>
<style>
body{font:15px system-ui;margin:24px auto;max-width:980px;padding:0 16px 120px;background:#161b19;color:#eae6d8}
h2{margin:30px 0 2px;color:#d8c27a}small,.file,.note{color:#a9a593}.note{display:block;margin:2px 0 8px}
.row{display:grid;grid-template-columns:50px 1fr 210px;gap:10px;align-items:center;padding:5px 0;border-top:1px solid #333}
.row.bad{background:#3a1f1f}.row b{color:#d8c27a}.file{display:block;font-size:12px}
.m{font-size:12px;color:#c9c5b4}.flag{color:#ff9c7a;font-weight:600}
button{font:inherit;padding:5px 11px;cursor:pointer;background:#2a312e;color:#eae6d8;border:1px solid #555;border-radius:6px}
button:hover{border-color:#d8c27a}#bar{position:fixed;left:0;right:0;bottom:0;background:#161b19;border-top:2px solid #d8c27a;padding:10px 16px}
#picks{font-size:18px;color:#d8c27a}label{cursor:pointer}
</style>
<h1>Orc, Wyvern and cave sounds: audition</h1>
<p>Local page. Each button plays the file once at its own loudness (the game evens the loudness with a per-file gain later). <b>Loop</b> repeats it (for the ambience, drums and wings). Under each file: length, peak, loudness (dBFS), the share of the energy above 4 kHz ("thin": over 35% is pingy or hissy), "tonal" when one tone rings (over 40%: meant to catch pingy metal, so voices, horns and chimes are often flagged and that is fine), "clipped" when it clips. <span class="flag">Red rows</span> have a warning. Tick the ones you like (<b>V3</b> = voice 3) and tell me the letters; write "download X" for a need where nothing fits. Measured by the page; I cannot hear any of it.</p>
<div id="app"></div>
<div id="bar"><button id="stop">Stop</button> Picks: <span id="picks">none</span> <button id="copy">Copy</button></div>
<script>
const GROUPS = __GROUPS__;
const ctx = new AudioContext(); let node = null;
const stop = () => { try { node && node.stop(); } catch {} node = null; };
document.getElementById('stop').onclick = stop;
const cache = new Map();
async function load(file) {
  if (!cache.has(file)) cache.set(file, fetch('/' + encodeURI(file)).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)));
  return cache.get(file);
}
function fft(re, im) { const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2;
      const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr]; } } } }
function measure(buf) {
  const ch = buf.getChannelData(0), N = ch.length, sr = buf.sampleRate; let peak = 0, sum = 0, clip = 0;
  for (let i = 0; i < N; i++) { const a = Math.abs(ch[i]); if (a > peak) peak = a; if (a >= 0.999) clip++; sum += ch[i] * ch[i]; }
  const SIZE = 4096, frames = Math.max(1, Math.min(60, Math.floor(N / SIZE))), spec = new Float64Array(SIZE / 2);
  for (let f = 0; f < frames; f++) { const start = frames === 1 ? 0 : Math.floor(f * (N - SIZE) / (frames - 1));
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE && start + i < N; i++) re[i] = ch[start + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE));
    fft(re, im); for (let k = 1; k < SIZE / 2; k++) spec[k] += re[k] * re[k] + im[k] * im[k]; }
  let total = 0, high = 0, best = 0, bestK = 0; const binHz = sr / SIZE;
  for (let k = 1; k < SIZE / 2; k++) { total += spec[k]; if (k * binHz > 4000) high += spec[k]; if (spec[k] > best) { best = spec[k]; bestK = k; } }
  let tone = 0; for (let k = Math.max(1, bestK - 2); k <= Math.min(SIZE / 2 - 1, bestK + 2); k++) tone += spec[k];
  const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
  return { seconds: N / sr, peak: db(peak), rms: db(Math.sqrt(sum / N)), high: total ? high / total : 0, tone: total ? tone / total : 0, toneHz: bestK * binHz, clipped: clip };
}
const app = document.getElementById('app'), picks = new Set(), results = {};
function warn(m) { const w = []; if (m.high > 0.35) w.push('thin'); if (m.tone > 0.4) w.push('tonal ' + Math.round(m.toneHz) + ' Hz'); if (m.clipped > 3) w.push('clipped'); if (m.peak < -24) w.push('quiet'); return w; }
for (const g of GROUPS) {
  const sec = document.createElement('section');
  sec.innerHTML = '<h2>' + g.id + ': ' + g.title + '</h2><span class="note">' + g.note + '</span>';
  g.files.forEach((file, i) => {
    const id = g.id + (i + 1), row = document.createElement('div'); row.className = 'row'; row.id = 'r-' + id;
    row.innerHTML = '<label><input type="checkbox"> <b>' + id + '</b></label><div><span class="file">' + file + '</span><span class="m" id="m-' + id + '">...</span></div><div><button>Play</button> <button>Loop</button></div>';
    const [play, loop] = row.querySelectorAll('button');
    const go = async (looping) => { stop(); const buf = await load(file); const s = ctx.createBufferSource(); s.buffer = buf; s.loop = looping; s.connect(ctx.destination); await ctx.resume(); s.start(); node = s; };
    play.onclick = () => go(false); loop.onclick = () => go(true);
    row.querySelector('input').onchange = (e) => { e.target.checked ? picks.add(id) : picks.delete(id); document.getElementById('picks').textContent = [...picks].join(' ') || 'none'; };
    sec.appendChild(row);
  });
  app.appendChild(sec);
}
document.getElementById('copy').onclick = () => navigator.clipboard.writeText([...picks].join(' '));
(async () => { for (const g of GROUPS) for (const [i, file] of g.files.entries()) { const id = g.id + (i + 1);
  try { const m = measure(await load(file)); results[id] = { file, ...m, warnings: warn(m) };
    const el = document.getElementById('m-' + id); const w = results[id].warnings;
    el.innerHTML = m.seconds.toFixed(2) + ' s · peak ' + m.peak.toFixed(1) + ' · loud ' + m.rms.toFixed(1) + ' dBFS · >4k ' + Math.round(m.high * 100) + '% · tone ' + Math.round(m.tone * 100) + '%' + (w.length ? ' · <span class="flag">' + w.join(', ') + '</span>' : '');
    if (w.length) document.getElementById('r-' + id).classList.add('bad');
  } catch (e) { results[id] = { file, error: String(e) }; document.getElementById('m-' + id).textContent = 'cannot decode'; } }
  window.__done = results; if (location.search.includes('report')) fetch('/report', { method: 'POST', body: JSON.stringify(results) }); })();
</script>`;

const page = PAGE.replace('__GROUPS__', JSON.stringify(GROUPS));
const MIME = {
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
};
let report = null;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/report') {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      report = JSON.parse(body);
      res.end('ok');
    });
    return;
  }
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/audition-orcs.html' || url === '/') {
    res.setHeader('content-type', 'text/html');
    return res.end(page);
  }
  const file = path.join(ROOT, url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !AUDIO.test(file)) {
    res.statusCode = 404;
    return res.end('no');
  }
  res.setHeader(
    'content-type',
    MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
  );
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, async () => {
  const total = GROUPS.reduce((n, g) => n + g.files.length, 0);
  if (!process.argv.includes('--measure')) {
    console.log(
      `${total} candidates in ${GROUPS.length} groups: http://localhost:${PORT}/audition-orcs.html (Ctrl+C to stop)`,
    );
    return;
  }
  // Measure in headless Chrome, muted (the page plays nothing unless a button is pressed).
  const chrome = spawn(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless=new',
      '--mute-audio',
      '--no-first-run',
      `--user-data-dir=${fs.mkdtempSync('/tmp/roe-aud-')}`,
      `http://localhost:${PORT}/audition-orcs.html?report`,
    ],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 600 && !report; i++) await new Promise((r) => setTimeout(r, 500));
  chrome.kill();
  server.close();
  if (!report) {
    console.error('no report');
    process.exit(1);
  }
  const rows = [];
  for (const g of GROUPS) {
    rows.push(
      `\n### ${g.id}: ${g.title}\n\n| id | file | s | peak | loud | >4k | tone | warnings |\n|---|---|---|---|---|---|---|---|`,
    );
    g.files.forEach((_, i) => {
      const m = report[g.id + (i + 1)];
      rows.push(
        m.error
          ? `| ${g.id}${i + 1} | ${m.file} | cannot decode | | | | | |`
          : `| ${g.id}${i + 1} | ${m.file} | ${m.seconds.toFixed(2)} | ${m.peak.toFixed(1)} | ${m.rms.toFixed(1)} | ${Math.round(m.high * 100)}% | ${Math.round(m.tone * 100)}% | ${m.warnings.join(', ')} |`,
      );
    });
  }
  fs.writeFileSync(
    path.resolve(
      fileURLToPath(new URL('..', import.meta.url)),
      'docs/audition-orcs-measurements.md',
    ),
    `# Audition measurements: sounds for the Orcs, the Wyvern and the cave\n\nGenerated by \`node scripts/audition-sounds.mjs --measure\` (decoded and measured in headless Chrome; see the script header). dBFS values; ">4k" is the share of energy above 4 kHz (over 35% is flagged thin), "tone" the share in the strongest tone (over 40% is flagged tonal: meant for pingy metal, so voices, horns and chimes are often flagged and that is fine). The listening page is \`node scripts/audition-sounds.mjs\`. Nothing here is heard by Claude.\n${rows.join('\n')}\n`,
  );
  console.log(`measured ${Object.keys(report).length} files`);
  process.exit(0);
});
