import { ICON_IDS, ICON_ROOT, TECH_IDS, techIconOf } from '@roe/game-data';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL(`../public/${ICON_ROOT}`, import.meta.url));

it('has exactly one icon for everything that needs one (missing? run `npx pnpm@10 icons`)', () => {
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.png'))
    .map((file) => file.replaceAll('\\', '/').replace('.png', ''));
  expect(files.sort()).toEqual([...ICON_IDS].sort());
});

it('shows every technology with one of them', () => {
  for (const tech of TECH_IDS) expect(ICON_IDS, tech).toContain(techIconOf(tech));
});
