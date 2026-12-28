import {
  attackOf,
  CHARACTER_PACK,
  UNITS,
  type AttackDefinition,
  type SoldierAnimation,
  type SoldierModel,
  type UnitKind,
} from '@roe/game-data';
import {
  Color,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
  type MeshStandardMaterial,
} from 'three';
import type { RenderedUnit } from '../renderedUnits';
import { ownerColor } from '../unitColors';
import { createAttachedProp, type AttachedProp } from './attachedProps';
import { dirtyAttribute } from '../../dirtyRange';
import type { BakedCharacter } from './bakeCharacter';
import {
  makeBakedSkinDepthMaterial,
  makeBakedSkinMaterial,
  makeBakedSkinXrayMaterial,
  type BakedSkinUniforms,
} from './bakedSkinMaterial';
import type { GearSource } from './soldierProps';
import { gearJobOf } from './gearJob';
import { atlasTint, bodyAttributes, onceAt, strideRate } from './villagerInstances';
import { MONSTER_PLAYER } from '@roe/sim';
import { isFriendly } from '../friendly';

const matrix = new Matrix4();
const position = new Vector3();
const quaternion = new Quaternion();
const up = new Vector3(0, 1, 0);
const scale = new Vector3();
const animValues: [number, number, number, number] = [0, 0, 0, 0];
const rgb: [number, number, number] = [0, 0, 0];
const flag = [0];
/** Team color of a unit with no owner to show: its own colors stay (see `TINT_FRAGMENT`). */
const KEEP_COLORS: [number, number, number] = [-1, -1, -1];
/** Soldiers have no profession tint; the attribute is still written (white = unused). */
const NO_TINT = new Color(1, 1, 1);

export interface SoldierInstances {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  depthMaterial: Material;
  /** Own and allied units' silhouettes where something hides them. */
  xrayMaterial: Material;
  /** Weapons and gear: one instanced mesh each, written by `update`. */
  props: readonly InstancedMesh[];
  update(mesh: InstancedMesh, units: readonly RenderedUnit[], time: number): void;
  dispose(): void;
}

/**
 * GPU resources and per-frame instance writing for one kind of soldier. Like the
 * villagers (baked skinning, one instanced mesh, the owner's color in the atlas), plus:
 * - attacks are timed by the simulation: the attack clip is placed at the attack's
 *   elapsed time, played at the speed that brings its hit moment (`attackHitAt`) onto
 *   the strike (`windup`); after the clip, the `ready` stance loops until the next one;
 * - death plays once and holds its last frame (the corpse then sinks, see
 *   `UnitFrameDriver`);
 * - the soldier's gear is always shown.
 */
export function createSoldierInstances(
  baked: BakedCharacter<SoldierAnimation | 'work'>,
  capacity: number,
  kind: UnitKind,
  soldier: SoldierModel,
  gear: readonly GearSource[],
): SoldierInstances {
  const fps = CHARACTER_PACK.bakeFps;
  const uniforms: BakedSkinUniforms = {
    uBones: { value: baked.boneTexture },
    uTime: { value: 0 },
    uFps: { value: fps },
  };
  const body = bodyAttributes(baked.geometry, capacity);
  const anim = dirtyAttribute(body.anim);
  const team = dirtyAttribute(body.team);
  const tint = dirtyAttribute(body.tint);
  const xray = dirtyAttribute(body.xray);
  // The body mesh is created by the caller; its matrices are wrapped on the first update.
  let matrices: ReturnType<typeof dirtyAttribute> | null = null;

  /** The color of the model's `tint.profession` cells (a Yeti's fur made earthy): white = none. */
  const skins = soldier.skins
    ? soldier.skins.map((hex) => new Color(hex))
    : [soldier.skin ? new Color(soldier.skin) : NO_TINT];
  const walkRate = strideRate(baked.clips.walk, soldier, UNITS[kind].speed);
  // Peons have no attack: their "attack" clip is never played by the simulation.
  const attack = attackOf(kind) as AttackDefinition | undefined;
  // Clip seconds per real second during an attack: the hit frame lands on the strike.
  const attackSpeed = attack ? soldier.attackHitAt / attack.windup : 1;
  const attackClip = baked.clips.attack;
  /** Looped while the unit works (a Peon); only some models have it. */
  const workClip = (baked.clips as Partial<typeof baked.clips>).work;

  const material = makeBakedSkinMaterial(
    baked.material,
    uniforms,
    atlasTint(soldier, baked.material.map),
  );
  const depthMaterial = makeBakedSkinDepthMaterial(uniforms);
  const xrayMaterial = makeBakedSkinXrayMaterial(uniforms);
  const props: AttachedProp[] = gear.map((source) =>
    createAttachedProp(source.geometry, source.material, uniforms, depthMaterial, capacity),
  );

  const jobGear = gear.some((g) => g.job);

  /** Writes the clip values for `unit` into `animValues`. */
  function animate(unit: RenderedUnit) {
    if (unit.activity === 'dying') {
      onceAt(baked.clips.death, unit.deathElapsed ?? 0, fps, animValues);
      return;
    }
    if (unit.asleep && soldier.sleep) {
      if (soldier.sleep.pose === 'death') {
        onceAt(baked.clips.death, soldier.sleep.at, fps, animValues);
      } else {
        const idle = baked.clips.idle;
        animValues[0] = idle.start;
        animValues[1] = idle.frames;
        animValues[2] = 0;
        animValues[3] = soldier.sleep.rate;
      }
      return;
    }
    const strikes = unit.activity === 'attacking' || unit.activity === 'casting';
    if (strikes && unit.attackElapsed !== null) {
      const clipTime = unit.attackElapsed * attackSpeed;
      if (clipTime < attackClip.duration) {
        onceAt(attackClip, clipTime, fps, animValues);
        return;
      }
    }
    if (workClip && unit.activity === 'working') {
      animValues[0] = workClip.start;
      animValues[1] = workClip.frames;
      animValues[2] = (unit.id * 0.37) % workClip.duration;
      animValues[3] = 1;
      return;
    }
    const name: SoldierAnimation =
      unit.activity === 'attacking' ? 'ready' : unit.activity === 'walking' ? 'walk' : 'idle';
    const clip = baked.clips[name];
    animValues[0] = clip.start;
    animValues[1] = clip.frames;
    animValues[2] = (unit.id * 0.37) % clip.duration;
    animValues[3] = name === 'walk' ? walkRate : 1;
  }

  return {
    geometry: baked.geometry,
    material,
    depthMaterial,
    xrayMaterial,
    props: props.map((p) => p.mesh),
    update(mesh, units, time) {
      uniforms.uTime.value = time;
      if (matrices?.attribute !== mesh.instanceMatrix)
        matrices = dirtyAttribute(mesh.instanceMatrix);
      scale.setScalar(soldier.scale);
      let count = 0;
      for (const unit of units) {
        if (unit.type !== kind || unit.inside) continue;
        if (count >= capacity) break;
        const i = count++;
        position.set(unit.x, unit.y + unit.lift, unit.z);
        quaternion.setFromAxisAngle(up, unit.heading);
        matrix.compose(position, quaternion, scale);
        matrices.write(i, matrix.elements);
        animate(unit);
        anim.write(i, animValues);
        // Monsters keep the colors of their model: a negative team color means "as it is".
        if (unit.ownerId === null || unit.ownerId === MONSTER_PLAYER) team.write(i, KEEP_COLORS);
        else team.write(i, ownerColor(unit.ownerId).toArray(rgb));
        flag[0] = unit.activity !== 'dying' && isFriendly(unit.ownerId) ? 1 : 0;
        xray.write(i, flag);
        // Units of one model differ in skin (by id) and workers show the gear of their job.
        tint.write(i, (skins[unit.id % skins.length] ?? NO_TINT).toArray(rgb));
        const job = jobGear ? gearJobOf(unit) : null;
        props.forEach((prop, p) => {
          const wants = gear[p]?.job;
          if (!wants || wants === job) prop.write(matrix, animValues);
        });
      }
      mesh.count = count;
      matrices.flush();
      anim.flush();
      team.flush();
      xray.flush();
      tint.flush();
      for (const prop of props) prop.finish();
    },
    dispose() {
      baked.geometry.dispose();
      baked.boneTexture.dispose();
      material.dispose();
      depthMaterial.dispose();
      xrayMaterial.dispose();
      for (const prop of props) prop.dispose();
    },
  };
}
