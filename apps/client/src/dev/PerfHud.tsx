import { Profiler, useEffect, useRef, useState, type ReactNode } from 'react';
import { perfSnapshot, perfStats, type PerfSnapshot } from './perfStats';

const REFRESH_MS = 500;
const TOGGLE_KEY = 'F9';

const ms = (value: number) => `${value.toFixed(1)} ms`;
const thousands = (value: number) =>
  value >= 1e6
    ? `${(value / 1e6).toFixed(2)} M`
    : value >= 1e3
      ? `${(value / 1e3).toFixed(1)} k`
      : `${value}`;

function describe(s: PerfSnapshot) {
  return [
    `FPS ${s.fps}   frame ${ms(s.frameMean)} · p95 ${ms(s.frameP95)} · max ${ms(s.frameMax)}`,
    `render JS ${ms(s.renderMean)} in ${s.render.passes} passes · ${s.render.calls} calls · ${thousands(s.render.triangles)} tris`,
    `GPU memory: ${s.memory.geometries} geometries · ${s.memory.textures} textures · ${s.memory.programs} programs`,
    `scene: ${s.scene.objects} objects · ${s.scene.meshes} meshes · ${s.scene.instancedMeshes} instanced (${thousands(s.scene.instances)}) · ${s.scene.skinned} skinned · ${s.scene.shadowLights} shadow lights`,
    `sim: ${s.ticksPerSecond} ticks/s · mean ${ms(s.tickMean)} · max ${ms(s.tickMax)}`,
    `React: ${s.commitsPerSecond} commits/s · ${ms(s.commitMs)}/s`,
    `JS heap: ${s.heapMb === null ? 'n/a' : `${s.heapMb.toFixed(0)} MB`}`,
  ].join('\n');
}

/**
 * Development: the performance overlay, toggled with F9. Its text is written straight into
 * the element twice a second; nothing here re-renders with the game. GPU time is on the
 * separate `?perf=1` counter (it must see the WebGL context being made).
 */
export function PerfHud() {
  const [open, setOpen] = useState(false);
  const text = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === TOGGLE_KEY) setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (text.current) text.current.textContent = describe(perfSnapshot());
    };
    update();
    const timer = window.setInterval(update, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [open]);

  return open ? <pre ref={text} className="perf-hud" /> : null;
}

/** Development: counts React commits of everything inside it for the overlay. */
export function CommitCounter({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Profiler id={id} onRender={(_id, _phase, actualDuration) => perfStats.commit(actualDuration)}>
      {children}
    </Profiler>
  );
}
