import { BUILDINGS, type BuildingId } from '../buildings/definitions.js';
import { UNITS, type UnitKind } from '../units/definitions.js';
import { TECHNOLOGIES, type TechId } from '../research/technologies.js';
import { isPlayableBuilding, isPlayableUnit } from '../factions/factions.js';
import { CHARACTER_PACK } from './characterPack.js';

const accessory = (file: string) => `${CHARACTER_PACK.dir}accessories/${file}.glb`;

export interface IconItem {
  modelPath: string;
  /** Rotation (degrees around X, then Y) that turns its flat side to the viewer. */
  turn: readonly [x: number, y: number];
  /** How far it leans to the right, in degrees (weapons lie across the picture). */
  lean: number;
}

/** Models with an icon that are neither a building nor a unit (technologies use them). */
export const ICON_ITEMS = {
  axe: { modelPath: accessory('axe_1handed'), turn: [0, 0], lean: 45 },
  bow: { modelPath: accessory('bow_withString'), turn: [90, 0], lean: 45 },
  shield: { modelPath: accessory('shield_badge_color'), turn: [0, 0], lean: 0 },
  sword: { modelPath: accessory('sword_1handed'), turn: [0, 0], lean: 45 },
} as const satisfies Record<string, IconItem>;

export type IconItemId = keyof typeof ICON_ITEMS;

/** An icon's name: its file under `ICON_ROOT`, without the extension. */
export type IconId = `buildings/${BuildingId}` | `units/${UnitKind}` | `items/${IconItemId}`;

/** Where the icons are, relative to the client's public root. */
export const ICON_ROOT = 'assets/icons';

const keysOf = <K extends string>(record: Readonly<Record<K, unknown>>) =>
  Object.keys(record) as K[];

/**
 * Every icon there is: all buildings, the units players command and the items. Rendered
 * from the game's models by `pnpm icons`; a test checks that none is missing.
 */
export const ICON_IDS: readonly IconId[] = [
  ...keysOf(BUILDINGS)
    .filter(isPlayableBuilding)
    .map((id): IconId => `buildings/${id}`),
  ...keysOf(UNITS)
    .filter((id) => UNITS[id].controllable && isPlayableUnit(id))
    .map((id): IconId => `units/${id}`),
  ...keysOf(ICON_ITEMS).map((id): IconId => `items/${id}`),
];

/** The picture of a technology: something it improves or unlocks. */
export const techIconOf = (tech: TechId): IconId => TECHNOLOGIES[tech].icon;
