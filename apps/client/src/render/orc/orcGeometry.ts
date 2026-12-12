import {
  BoxGeometry,
  CylinderGeometry,
  ConeGeometry,
  Euler,
  Matrix4,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, prepare } from '../units/baked/propGeometry';

/**
 * Code-built props of the orc look (C.8a): vertex-colored low-poly shapes, each one merged
 * geometry standing on the ground at the origin, facing +Z. No models: the pack has none.
 */

const WOOD = '#4a3626';
const DARK_WOOD = '#3a2a1e';
const IRON = '#6b6258';
const BONE = '#d8cdb6';
const OLD_BONE = '#c2b595';
const HIDE = '#8b6a4a';
const SOCKET = '#1d1710';

const merge = (parts: BufferGeometry[]) => mergeGeometries(parts.map((g) => prepare(g)));

/** A post with a sharpened top and an iron band. */
export function stake(): BufferGeometry {
  const post = paint(new CylinderGeometry(0.1, 0.14, 1.7, 6), WOOD).translate(0, 0.85, 0);
  const tip = paint(new ConeGeometry(0.14, 0.45, 6), DARK_WOOD).translate(0, 1.92, 0);
  const band = paint(new CylinderGeometry(0.16, 0.16, 0.12, 6), IRON).translate(0, 1.2, 0);
  return merge([post, tip, band]);
}

/** A skull on a tall pole, with horns. */
export function skullPole(): BufferGeometry {
  const pole = paint(new CylinderGeometry(0.08, 0.11, 3.2, 6), WOOD).translate(0, 1.6, 0);
  const skull = paint(new SphereGeometry(0.34, 8, 6), BONE).translate(0, 3.3, 0);
  const eyeA = paint(new SphereGeometry(0.09, 5, 4), SOCKET).translate(-0.12, 3.35, 0.27);
  const eyeB = paint(new SphereGeometry(0.09, 5, 4), SOCKET).translate(0.12, 3.35, 0.27);
  const hornA = paint(new ConeGeometry(0.1, 0.5, 5), OLD_BONE)
    .rotateZ(0.9)
    .translate(-0.4, 3.55, 0);
  const hornB = paint(new ConeGeometry(0.1, 0.5, 5), OLD_BONE)
    .rotateZ(-0.9)
    .translate(0.4, 3.55, 0);
  return merge([pole, skull, eyeA, eyeB, hornA, hornB]);
}

/**
 * A curved tusk: a chain of tapering segments along a circular arc in the XY plane, base
 * at the origin rising straight up, curving toward +X. `length` along the curve, `bend`
 * the angle it turns through (radians).
 */
export function tusk(
  length: number,
  baseRadius: number,
  bend: number,
  color = BONE,
): BufferGeometry {
  const segments = 7;
  const radius = length / bend;
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * bend;
    const a1 = ((i + 1) / segments) * bend;
    const top = baseRadius * (1 - (i + 1) / segments) + 0.01;
    const bottom = baseRadius * (1 - i / segments) + 0.01;
    const h = (length / segments) * 1.04;
    const mid = (a0 + a1) / 2;
    // The arc's centre is at (radius, 0): the point at angle a is (radius (1 − cos a), radius sin a).
    const px = radius * (1 - Math.cos(mid));
    const py = radius * Math.sin(mid);
    const segment = paint(new CylinderGeometry(top, bottom, h, 6), i % 2 ? color : OLD_BONE);
    segment.rotateZ(-mid).translate(px, py, 0);
    parts.push(segment);
  }
  return merge(parts);
}

/** Two big tusks standing either side of a door, tips leaning together: an arch. */
export function tuskArch(span: number): BufferGeometry {
  const left = tusk(3.4, 0.28, 1.1).translate(-span / 2, 0, 0);
  // The right one is the left mirrored, which turns its faces inside out: turn them back.
  const right = flipFaces(
    tusk(3.4, 0.28, 1.1)
      .scale(-1, 1, 1)
      .translate(span / 2, 0, 0),
  );
  return mergeGeometries([left, right]);
}

function flipFaces(geometry: BufferGeometry): BufferGeometry {
  const index = geometry.index;
  if (!index) {
    // Non-indexed: swap two vertices of every triangle.
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const color = geometry.getAttribute('color');
    for (let i = 0; i < position.count; i += 3) {
      for (const attribute of [position, normal, color]) {
        if (!attribute) continue;
        for (let c = 0; c < attribute.itemSize; c++) {
          const a = attribute.getComponent(i + 1, c);
          attribute.setComponent(i + 1, c, attribute.getComponent(i + 2, c));
          attribute.setComponent(i + 2, c, a);
        }
      }
    }
    return geometry;
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  return geometry;
}

/** A pole for a banner, with a crossbar and a bone ring. */
export function bannerPole(): BufferGeometry {
  const pole = paint(new CylinderGeometry(0.07, 0.1, 4.2, 6), WOOD).translate(0, 2.1, 0);
  const bar = paint(new CylinderGeometry(0.05, 0.05, 1.2, 5), WOOD)
    .rotateZ(Math.PI / 2)
    .translate(0, 3.9, 0);
  const tip = paint(new ConeGeometry(0.1, 0.4, 5), BONE).translate(0, 4.4, 0);
  const ring = paint(new TorusGeometry(0.16, 0.04, 4, 8), BONE).translate(0, 3.9, 0.12);
  return merge([pole, bar, tip, ring]);
}

/** A hanging cloth with a swallowtail, in white: the owner's color multiplies it; fur trim on top. */
export function bannerCloth(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(0.5, 0);
  shape.lineTo(0.5, -1.6);
  shape.lineTo(0.25, -1.3);
  shape.lineTo(0, -1.7);
  shape.lineTo(-0.25, -1.3);
  shape.lineTo(-0.5, -1.6);
  shape.closePath();
  const cloth = paint(new ShapeGeometry(shape), '#ffffff').translate(0, 3.85, 0.06);
  const fur = paint(new BoxGeometry(1.15, 0.22, 0.14), '#2c2018').translate(0, 3.78, 0.06);
  return merge([cloth, fur]);
}

/** A rack of bones: two posts, a crossbar, three ribs and a skull. */
export function boneRack(): BufferGeometry {
  const postA = paint(new CylinderGeometry(0.08, 0.1, 2, 6), WOOD).translate(-0.9, 1, 0);
  const postB = paint(new CylinderGeometry(0.08, 0.1, 2, 6), WOOD).translate(0.9, 1, 0);
  const bar = paint(new CylinderGeometry(0.06, 0.06, 2, 6), DARK_WOOD)
    .rotateZ(Math.PI / 2)
    .translate(0, 1.85, 0);
  const parts = [postA, postB, bar];
  for (const x of [-0.5, 0, 0.5]) {
    // A rib hangs from the bar: half a ring in the XY plane.
    const rib = paint(new TorusGeometry(0.42, 0.05, 4, 8, Math.PI), BONE)
      .rotateZ(Math.PI)
      .translate(x, 1.78, 0);
    parts.push(rib);
  }
  parts.push(paint(new SphereGeometry(0.24, 7, 5), BONE).translate(0.9, 2.15, 0));
  parts.push(paint(new SphereGeometry(0.06, 4, 3), SOCKET).translate(0.84, 2.18, 0.2));
  parts.push(paint(new SphereGeometry(0.06, 4, 3), SOCKET).translate(0.96, 2.18, 0.2));
  return merge(parts);
}

/** A hide stretched on a frame, with lashings and two spikes. */
export function hideFrame(): BufferGeometry {
  const postA = paint(new CylinderGeometry(0.07, 0.09, 2.2, 6), WOOD).translate(-0.8, 1.1, 0);
  const postB = paint(new CylinderGeometry(0.07, 0.09, 2.2, 6), WOOD).translate(0.8, 1.1, 0);
  const top = paint(new CylinderGeometry(0.05, 0.05, 1.8, 6), DARK_WOOD)
    .rotateZ(Math.PI / 2)
    .translate(0, 2.05, 0);
  const bottom = paint(new CylinderGeometry(0.05, 0.05, 1.8, 6), DARK_WOOD)
    .rotateZ(Math.PI / 2)
    .translate(0, 0.55, 0);
  const hide = paint(new BoxGeometry(1.5, 1.35, 0.05), HIDE).translate(0, 1.3, 0);
  const spikeA = paint(new ConeGeometry(0.08, 0.45, 5), BONE).translate(-0.8, 2.45, 0);
  const spikeB = paint(new ConeGeometry(0.08, 0.45, 5), BONE).translate(0.8, 2.45, 0);
  return merge([postA, postB, top, bottom, hide, spikeA, spikeB]);
}

/** Two sharpened stakes standing on a wall segment (a pair to run along +X, 2 long). */
export function wallSpikes(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const x of [-0.55, 0.55]) {
    parts.push(paint(new ConeGeometry(0.13, 0.8, 5), DARK_WOOD).translate(x, 0.4, 0));
  }
  return merge(parts);
}

/** Transform of a prop: position, a turn around Y and a uniform scale. */
export function propMatrix(x: number, y: number, z: number, turn: number, scale = 1): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(0, turn, 0)),
    new Vector3(scale, scale, scale),
  );
}
