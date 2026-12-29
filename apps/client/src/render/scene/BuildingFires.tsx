import { buildingMaxHealth, type BuildingInstance, type GameState } from '@roe/sim';
import { cameraFocus } from '../camera/cameraFocus';
import { buildingInSight } from '../fog/knowledge';
import { useGameStore } from '../../state/gameStore';
import { drawsEffects, useSettingsStore } from '../../state/settingsStore';
import {
  canBurn,
  fireLevel,
  fireSources,
  FIRE_RULES,
  nearestTo,
  type FireLevel,
  type FireSources,
} from './fireSources';
import { SmokePuffs, type SmokeStyle } from './SmokePuffs';

/** Small flames licking from a smouldering roof. */
const SMALL_FLAMES: SmokeStyle = {
  color: '#ff8a2a',
  opacity: 0.85,
  maxPuffs: 160,
  emitEvery: 0.1,
  lifetime: 0.65,
  rise: 1.2,
  drift: 0.15,
  startSize: 0.5,
  endSize: 0.1,
  glow: 0.9,
};
/** A blaze: bigger, faster flames. */
const BIG_FLAMES: SmokeStyle = {
  color: '#ff6a12',
  opacity: 0.9,
  maxPuffs: 320,
  emitEvery: 0.07,
  lifetime: 0.8,
  rise: 2.2,
  drift: 0.25,
  startSize: 0.75,
  endSize: 0.15,
  glow: 1,
};
/** Light grey smoke over a smouldering building. */
const LIGHT_SMOKE: SmokeStyle = {
  color: '#a29b91',
  opacity: 0.34,
  maxPuffs: 160,
  emitEvery: 0.35,
  lifetime: 3.6,
  rise: 7,
  drift: 2.2,
  startSize: 0.3,
  endSize: 0.9,
};
/** Thick dark smoke over a blaze. */
const DARK_SMOKE: SmokeStyle = {
  color: '#4a4440',
  opacity: 0.4,
  maxPuffs: 240,
  emitEvery: 0.3,
  lifetime: 5,
  rise: 10,
  drift: 2.8,
  startSize: 0.35,
  endSize: 1.6,
};

interface Burning {
  building: BuildingInstance;
  level: FireLevel;
  x: number;
  z: number;
}

/** Damaged buildings that burn and are in the local player's sight. */
function burningIn(state: GameState): Burning[] {
  const ids = Object.keys(state.buildingDamage);
  if (ids.length === 0) return [];
  const damaged = new Set(ids.map(Number));
  const out: Burning[] = [];
  for (const building of state.buildings) {
    if (!damaged.has(building.id) || !canBurn(building.type)) continue;
    const max = buildingMaxHealth(state.research, building, state.construction[building.id]);
    const left = max - (state.buildingDamage[building.id] ?? 0);
    const level = fireLevel(left, max);
    if (level === 0 || !buildingInSight(building)) continue;
    out.push({ building, level, x: building.x, z: building.z });
  }
  return out;
}

const empty = (): FireSources => ({ flames: [], smoke: [] });

/** The four emitter lists, worked out once per game state (10 times a second). */
function createFireLists() {
  let from: GameState | null = null;
  let lists = { smoulder: empty(), blaze: empty() };
  return () => {
    const { state, heights } = useGameStore.getState();
    if (state === from) return lists;
    from = state;
    lists = { smoulder: empty(), blaze: empty() };
    for (const { building, level } of nearestTo(
      burningIn(state),
      cameraFocus,
      FIRE_RULES.maxBuildings,
    )) {
      const ground = heights.getHeightAt(building.x, building.z);
      fireSources(building, level, ground, level === 2 ? lists.blaze : lists.smoulder);
    }
    return lists;
  };
}

const fireLists = createFireLists();
const smallFlames = () => fireLists().smoulder.flames;
const lightSmoke = () => fireLists().smoulder.smoke;
const bigFlames = () => fireLists().blaze.flames;
const darkSmoke = () => fireLists().blaze.smoke;

/**
 * Fire and smoke on damaged buildings, from the health the client already has: small
 * flames and light smoke below 60 % health, a blaze with dark smoke below 30 %
 * (`FIRE_RULES`). Walls don't burn. Only buildings in sight burn (a ghost in the fog
 * shows nothing); at most `FIRE_RULES.maxBuildings`, the nearest to the camera. Pooled
 * instanced puffs, a fixed number per kind. Off with the "Fire and smoke" setting.
 */
export function BuildingFires() {
  const enabled = useSettingsStore(drawsEffects);
  if (!enabled) return null;
  return (
    <>
      <SmokePuffs emitters={smallFlames} style={SMALL_FLAMES} />
      <SmokePuffs emitters={bigFlames} style={BIG_FLAMES} />
      <SmokePuffs emitters={lightSmoke} style={LIGHT_SMOKE} />
      <SmokePuffs emitters={darkSmoke} style={DARK_SMOKE} />
    </>
  );
}
