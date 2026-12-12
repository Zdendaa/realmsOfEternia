import type { WeaponId } from '@roe/game-data';
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, prepare } from './propGeometry';

/**
 * The Orcs' gear, built in code (the Quaternius pack has none): vertex-colored low-poly
 * shapes in the character's own space (model units, Y up, +Z in front), each placed around
 * the joint of the bone it is skinned to (`soldierProps`). Sizes are for models about 3.2
 * units tall before their scale.
 */

const IRON = '#767b82';
const DARK_IRON = '#4b4f55';
const WOOD = '#8a5a32';
const DARK_WOOD = '#3c2a1b';
const LEATHER = '#5b3f2a';
const BONE = '#d8cdb6';
const CLOTH = '#7a1f1f';
const SACK = '#a68b5b';

const merge = (parts: BufferGeometry[]) => mergeGeometries(parts.map((g) => prepare(g)));

/** Where each piece goes, in the character's space relative to its bone's joint. */
export interface GearShape {
  /** The bone it follows. */
  bone: string;
  build: () => BufferGeometry;
  /** Moved by this much from the bone's joint. */
  at: readonly [x: number, y: number, z: number];
}

/** An iron cap with a nasal bar: a half dome, a brim and a bar down the face. */
function orcHelmet(): BufferGeometry {
  const dome = paint(new SphereGeometry(0.62, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), IRON);
  const brim = paint(new CylinderGeometry(0.66, 0.66, 0.1, 10), DARK_IRON).translate(0, 0, 0);
  const bar = paint(new BoxGeometry(0.1, 0.5, 0.08), DARK_IRON).translate(0, -0.22, 0.6);
  const rivets = [-0.3, 0.3].map((x) =>
    paint(new SphereGeometry(0.06, 5, 4), BONE).translate(x, 0.15, 0.58),
  );
  return merge([dome, brim, bar, ...rivets]);
}

/** A round wooden shield with an iron boss and rim, facing forward (+Z). */
function roundShield(): BufferGeometry {
  const board = paint(new CylinderGeometry(0.75, 0.75, 0.12, 14), WOOD).rotateZ(Math.PI / 2);
  const rim = paint(new TorusGeometry(0.75, 0.07, 5, 14), DARK_IRON).rotateY(Math.PI / 2);
  const boss = paint(new SphereGeometry(0.2, 7, 5), IRON).translate(0.12, 0, 0);
  const spike = paint(new ConeGeometry(0.08, 0.28, 5), BONE)
    .rotateZ(-Math.PI / 2)
    .translate(0.3, 0, 0);
  return merge([board, rim, boss, spike]);
}

/** A horned helm for a chief: a heavy dome with two long curved horns and a brow band. */
function hornedHelm(): BufferGeometry {
  const dome = paint(new SphereGeometry(0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), DARK_IRON);
  const band = paint(new CylinderGeometry(0.74, 0.74, 0.16, 10), IRON);
  const parts = [dome, band];
  for (const side of [-1, 1]) {
    let x = 0.65 * side;
    let y = 0.05;
    for (let i = 0; i < 4; i++) {
      const horn = paint(new CylinderGeometry(0.13 - i * 0.025, 0.17 - i * 0.025, 0.4, 6), BONE);
      horn.rotateZ(-side * (0.5 + i * 0.35)).translate(x, y, 0);
      parts.push(horn);
      x += side * 0.3 * Math.cos(0.5 + i * 0.35 - 0.5);
      y += 0.3 * Math.sin(0.5 + i * 0.4) + 0.15;
    }
  }
  return merge(parts);
}

/** A cloak hanging from the shoulders down the back, in red with a dark fur collar. */
function warCape(): BufferGeometry {
  const cloth = paint(new BoxGeometry(1.5, 1.9, 0.08), CLOTH).translate(0, -0.9, -0.55);
  const hem = paint(new BoxGeometry(1.5, 0.14, 0.1), DARK_WOOD).translate(0, -1.85, -0.55);
  const collar = paint(new CylinderGeometry(0.62, 0.7, 0.28, 9), DARK_WOOD).translate(
    0,
    0.02,
    -0.12,
  );
  return merge([cloth, hem, collar]);
}

/** A huge spiked club held upright: a tapered log with iron studs and a thick head. */
function bigClub(): BufferGeometry {
  const shaft = paint(new CylinderGeometry(0.12, 0.17, 2.0, 7), WOOD).translate(0, 0.6, 0);
  const head = paint(new CylinderGeometry(0.42, 0.24, 1.0, 8), DARK_WOOD).translate(0, 1.9, 0);
  const parts = [shaft, head];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stud = paint(new ConeGeometry(0.09, 0.3, 5), IRON);
    stud
      .rotateZ(-Math.PI / 2)
      .rotateY(-a)
      .translate(Math.cos(a) * 0.45, 1.85 + (i % 2) * 0.28, Math.sin(a) * 0.45);
    parts.push(stud);
  }
  parts.push(paint(new SphereGeometry(0.24, 6, 5), IRON).translate(0, 2.45, 0));
  return merge(parts);
}

/** A leather quiver on the back full of throwing axes. */
function axeQuiver(): BufferGeometry {
  const tube = paint(new CylinderGeometry(0.2, 0.17, 1.1, 8), LEATHER)
    .rotateZ(0.3)
    .translate(0.25, -0.2, -0.55);
  const parts = [tube];
  for (const dx of [-0.08, 0.1, 0.28]) {
    const haft = paint(new CylinderGeometry(0.035, 0.035, 0.7, 5), WOOD)
      .rotateZ(0.3)
      .translate(0.3 + dx, 0.55, -0.55);
    const blade = paint(new BoxGeometry(0.34, 0.22, 0.05), IRON).translate(0.42 + dx, 0.85, -0.55);
    parts.push(haft, blade);
  }
  const strap = paint(new BoxGeometry(0.12, 1.5, 0.05), LEATHER)
    .rotateZ(-0.7)
    .translate(0, -0.1, -0.35);
  parts.push(strap);
  return merge(parts);
}

/** A throwing axe, held up: a short haft with a broad iron blade. */
function throwingAxe(): BufferGeometry {
  const haft = paint(new CylinderGeometry(0.05, 0.06, 0.85, 6), WOOD).translate(0, 0.3, 0);
  const blade = paint(new BoxGeometry(0.5, 0.3, 0.07), IRON).translate(0.2, 0.62, 0);
  const edge = paint(new BoxGeometry(0.08, 0.38, 0.05), DARK_IRON).translate(0.45, 0.62, 0);
  return merge([haft, blade, edge]);
}

/** A leather headband with a bone ring: for a thrower with no helm. */
function headband(): BufferGeometry {
  const band = paint(new TorusGeometry(0.55, 0.06, 5, 12), LEATHER).rotateX(Math.PI / 2);
  const bone = paint(new SphereGeometry(0.1, 5, 4), BONE).translate(0, 0, 0.58);
  return merge([band, bone]);
}

/** A sack on the back, tied at the top. */
function sack(): BufferGeometry {
  const body = paint(new SphereGeometry(0.55, 8, 6), SACK)
    .scale(1, 1.15, 0.9)
    .translate(0, -0.2, -0.6);
  const neck = paint(new ConeGeometry(0.26, 0.4, 7), SACK).translate(0, 0.5, -0.6);
  const rope = paint(new TorusGeometry(0.2, 0.04, 4, 8), LEATHER)
    .rotateX(Math.PI / 2)
    .translate(0, 0.3, -0.6);
  return merge([body, neck, rope]);
}

/** A big hammer for a peon: a short haft and a block head. */
function hammer(): BufferGeometry {
  const haft = paint(new CylinderGeometry(0.06, 0.07, 1.0, 6), WOOD).translate(0, 0.35, 0);
  const head = paint(new BoxGeometry(0.55, 0.3, 0.3), IRON).translate(0, 0.9, 0);
  return merge([haft, head]);
}

/** A woodcutter's axe: a long haft, a broad bearded blade. */
function orcAxe(): BufferGeometry {
  const haft = paint(new CylinderGeometry(0.06, 0.07, 1.5, 6), WOOD).translate(0, 0.5, 0);
  const blade = paint(new BoxGeometry(0.1, 0.5, 0.5), IRON, '#9aa1a8').translate(0, 1.05, 0.25);
  return merge([haft, blade]);
}

/** A miner's pickaxe: a haft with a double point across the top. */
function orcPickaxe(): BufferGeometry {
  const haft = paint(new CylinderGeometry(0.06, 0.07, 1.4, 6), WOOD).translate(0, 0.45, 0);
  const bar = paint(new BoxGeometry(0.12, 0.12, 1.0), DARK_IRON).translate(0, 1.15, 0);
  const tips = [-1, 1].map((side) =>
    paint(new ConeGeometry(0.08, 0.3, 4), IRON)
      .rotateX(side * (Math.PI / 2))
      .translate(0, 1.15, side * 0.6),
  );
  return merge([haft, bar, ...tips]);
}

/** A worker's tunic around the torso, in the color of the job. */
const tunic = (color: string) => (): BufferGeometry => {
  const band = paint(new CylinderGeometry(0.62, 0.7, 0.6, 8, 1, true), color).scale(1, 1, 0.9);
  const hem = paint(new CylinderGeometry(0.7, 0.72, 0.08, 8, 1, true), '#2e2218')
    .scale(1, 1, 0.9)
    .translate(0, -0.3, 0);
  return merge([band, hem]);
};

/** A staff topped with a skull and feathers, for the Shaman. */
function skullStaff(): BufferGeometry {
  const shaft = paint(new CylinderGeometry(0.06, 0.08, 2.6, 6), DARK_WOOD).translate(0, 0.9, 0);
  const skull = paint(new SphereGeometry(0.26, 7, 5), BONE).translate(0, 2.35, 0);
  const eyes = [-0.09, 0.09].map((x) =>
    paint(new SphereGeometry(0.06, 4, 3), '#1d1710').translate(x, 2.4, 0.2),
  );
  const feathers = [-0.25, 0, 0.25].map((x, i) =>
    paint(new ConeGeometry(0.06, 0.55, 4), i === 1 ? '#3b8f4a' : '#c8452f').translate(
      x,
      2.7,
      -0.05,
    ),
  );
  return merge([shaft, skull, ...eyes, ...feathers]);
}

/** The Orcs' gear by id: which bone it follows, how it is built and where it sits. */
export const ORC_GEAR: Partial<Record<WeaponId, GearShape>> = {
  orcHelmet: { bone: 'Head', build: orcHelmet, at: [0, 0.4, 0] },
  roundShield: { bone: 'Torso', build: roundShield, at: [0.95, 0.05, 0.5] },
  hornedHelm: { bone: 'Head', build: hornedHelm, at: [0, 0.4, 0] },
  warCape: { bone: 'Torso', build: warCape, at: [0, 0.6, 0] },
  bigClub: { bone: 'Middle1.R', build: bigClub, at: [0, -0.3, 0] },
  axeQuiver: { bone: 'Torso', build: axeQuiver, at: [0, 0.3, 0] },
  throwingAxe: { bone: 'Middle1.R', build: throwingAxe, at: [0, -0.1, 0] },
  headband: { bone: 'Head', build: headband, at: [0, 0.68, 0] },
  sack: { bone: 'Torso', build: sack, at: [0, 0.3, 0] },
  hammer: { bone: 'Middle1.R', build: hammer, at: [0, -0.1, 0] },
  orcAxe: { bone: 'Middle1.R', build: orcAxe, at: [0, -0.1, 0] },
  orcPickaxe: { bone: 'Middle1.R', build: orcPickaxe, at: [0, -0.1, 0] },
  tunicBuild: { bone: 'Torso', build: tunic('#a8522f'), at: [0, 0.05, 0] },
  tunicChop: { bone: 'Torso', build: tunic('#4f6b3a'), at: [0, 0.05, 0] },
  tunicMine: { bone: 'Torso', build: tunic('#5d6670'), at: [0, 0.05, 0] },
  tunicSack: { bone: 'Torso', build: tunic('#b8934a'), at: [0, 0.05, 0] },
  skullStaff: { bone: 'Middle1.R', build: skullStaff, at: [0, -0.3, 0] },
};
