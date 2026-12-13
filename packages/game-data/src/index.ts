export {
  CHARACTER_PACK,
  RIG_MEDIUM,
  type AnimationClipRef,
  type CharacterAnimation,
  type AtlasCell,
  type CharacterModel,
  type SoldierAnimation,
  type SoldierModel,
  type GearJob,
  type WeaponId,
} from './assets/characterPack.js';
export {
  buildingOfRole,
  DEFAULT_FACTION,
  FACTION_IDS,
  FACTIONS,
  factionOfBuilding,
  factionOfUnit,
  factionsOfBuilding,
  factionsOfUnit,
  isPlayableBuilding,
  isPlayableUnit,
  SHARED_BUILDINGS,
  SHARED_TECHNOLOGIES,
  SHARED_UNITS,
  isFactionId,
  isHallBuilding,
  isSerfKind,
  isWorkerKind,
  NEUTRAL_BUILDINGS,
  NEUTRAL_UNITS,
  unitOfRole,
  workerKindOf,
  type FactionId,
} from './factions/factions.js';
export {
  buildingForFaction,
  CANONICAL_FACTION,
  roleOfBuilding,
  roleOfUnit,
  translateBuildingBetween,
  translateUnitBetween,
  unitForFaction,
} from './factions/translate.js';
export {
  BUILDING_ROLES,
  UNIT_ROLES,
  type BuildingRole,
  type FactionDefinition,
  type UnitRole,
} from './factions/types.js';
export { CAVE_RULES } from './cave/rules.js';
export { MONSTER_PACK } from './assets/monsterPack.js';
export { ORC_PACK } from './assets/orcPack.js';
export {
  DECORATION_BODIES,
  FOREST_PACK,
  type ForestModel,
  type TreeKind,
} from './assets/forestPack.js';
export {
  ICON_IDS,
  ICON_ITEMS,
  ICON_ROOT,
  techIconOf,
  type IconId,
  type IconItem,
  type IconItemId,
} from './assets/icons.js';
export { HEXAGON_PACK } from './assets/hexagonPack.js';
export { MEDIEVAL_PACK, type MaterialOverride } from './assets/medievalPack.js';
export { SIEGE_MODELS, SIEGE_SIZE } from './assets/siegeModels.js';
export {
  BUILDINGS,
  depositOf,
  housingOf,
  isBuildingId,
  isWalkableBuilding,
  isWall,
  towerOf,
  upgradesOf,
  isGate,
  gateFor,
  wallTierOf,
  modelPathOf,
  buildingHealthOf,
  buildingSightOf,
  productionOf,
  trainsOf,
  researchesAt,
  tradesAt,
  maxPerPlayerOf,
  isDemolishable,
  isAllowedInCave,
  ORC_TINT,
  buildingRequirementOf,
  type BuildingId,
} from './buildings/definitions.js';
export {
  isTechId,
  prerequisitesOf,
  RESEARCH_RULES,
  TECH_IDS,
  TECHNOLOGIES,
  type EconomyStat,
  type StatEffect,
  type TechBranch,
  type TowerStat,
  type UnitStat,
  type UnitTarget,
  type TechId,
  type TechnologyDefinition,
} from './research/technologies.js';
export { unitRequirementOf, unlocksOf } from './research/unlocks.js';
export { buildingFacts, techFacts, type Fact } from './tooltips/facts.js';
export { BUILDING_CATEGORIES, type BuildingCategory } from './buildings/types.js';
export { BUILDING_SIGHT } from './buildings/sight.js';
export { SHRINE_RULES } from './buildings/shrine.js';
export { CONSTRUCTION_RULES } from './buildings/construction.js';
export { REPAIR_RULES } from './buildings/repair.js';
export { DEMOLITION_RULES } from './buildings/demolition.js';
export { WALL_RULES } from './buildings/walls.js';
export { tileOffsets } from './buildings/tiling.js';
export type {
  BuildingDefinition,
  FarmProduction,
  HarvestProduction,
  ModelPartPlacement,
  ModelTiling,
  ProcessProduction,
  ProductionDefinition,
  ResourceAmount,
  SpinningPart,
  TowerDefinition,
  WallModel,
} from './buildings/types.js';
export { PROPS, type PropDefinition, type PropId } from './props/definitions.js';
export {
  BUILDING_PROPS,
  type BuildingPropsDefinition,
  type PropSets,
  type PropSlot,
} from './props/buildingProps.js';
export {
  isTradedResource,
  MARKET_RESOURCES,
  MARKET_RULES,
  TRADED_RESOURCES,
  type TradedResource,
  type TradedResourceDefinition,
} from './economy/market.js';
export { STARTING_RESOURCES, STORAGE_BUILDINGS } from './economy/startingResources.js';
export {
  isResourceId,
  RESOURCE_IDS,
  RESOURCES,
  resourcesIn,
  type ResourceAmounts,
  type ResourceCategory,
  type ResourceCost,
  type ResourceDefinition,
  type ResourceId,
} from './resources/definitions.js';
export { GATHER_RULES, RESOURCE_NODES, type ResourceNodeDefinition } from './resources/nodes.js';
export { PROTOTYPE_MAP } from './maps/prototype.js';
export { SKIRMISH_MAP } from './maps/skirmish.js';
export { SHRINE_ISLES_MAP } from './maps/shrineIsles.js';
export { THE_DEEP_MAP } from './maps/theDeep.js';
export { SKIRMISH_MAPS, skirmishMapById, type SkirmishMapEntry } from './maps/skirmishMaps.js';
export { PLAYER_COLOR_IDS, PLAYER_COLORS, type PlayerColorId } from './match/colors.js';
export {
  AI_BEHAVIORS,
  AI_DIFFICULTIES,
  AI_RULES,
  AI_PERSONALITIES,
  AI_UNIT_STRENGTH,
  isAiDifficultyId,
  isAiPersonalityId,
  type AiBehavior,
  type AiDifficultyDefinition,
  type AiOverrides,
  type AiDifficultyId,
  type AiPersonalityDefinition,
  type AiPersonalityId,
  type AiRecallRule,
  type AiWallDefinition,
  type GatheredResource,
  type ArmyRole,
  type SiegeRole,
} from './match/ai.js';
export {
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_SETTLEMENT,
  type BuildingPlacement,
  type SettlementLayout,
} from './maps/prototypeSettlement.js';
export {
  ABILITIES,
  abilityOf,
  isAbilityId,
  type AbilityDefinition,
  type AbilityEffect,
  type AbilityId,
  type AbilityTarget,
  type BoostStat,
} from './heroes/abilities.js';
export {
  HERO_IDS,
  HERO_RULES,
  HEROES,
  isHeroId,
  type HeroDefinition,
  type HeroId,
} from './heroes/definitions.js';
export {
  attackOf,
  combatOf,
  isFlying,
  isUnitKind,
  UNITS,
  type UnitKind,
} from './units/definitions.js';
export type { UnitDefinition } from './units/types.js';
export {
  BUILDING_COMBAT,
  BREACH_RULES,
  COMBAT_RULES,
  damageAgainst,
  hitsAir,
  type ArmorClass,
  type AttackDefinition,
  type CombatStats,
} from './units/combat.js';
export {
  PROFESSIONS,
  type HatStyle,
  type ProfessionDefinition,
  type ProfessionId,
} from './units/professions.js';
export { SOUND_FILES, type SoundFileId } from './audio/files.js';
export { MUSIC, type MusicDefinition } from './audio/music.js';
export {
  FACTION_VOICES,
  ORC_ORDER_VOICE_LINES,
  ORC_SELECT_VOICE_LINES,
  ORDER_VOICE_LINES,
  UNIT_VOICES,
  WYVERN_VOICE_LINES,
  SELECT_VOICE_LINES,
  WORK_DONE_VOICE_LINES,
} from './audio/voiceLines.js';
export { COMBAT_PRESENTATION, type CombatRules } from './match/combatPresentation.js';
export { AMBIENCE, type AmbienceDefinition, type AmbienceLayer } from './audio/ambience.js';
export type { Material, Weapon } from './units/combat.js';
export { SOUND_ROOT, SOUNDS, type SoundId } from './audio/sounds.js';
export {
  LICENSE_INFO,
  SOUND_CATEGORIES,
  SOUND_LICENSES,
  type SoundCategory,
  type SoundDefinition,
  type SoundFile,
  type SoundLicense,
} from './audio/types.js';
export {
  BUILT_SOUNDS,
  DEATH_BY_UNIT,
  CAST_SOUNDS,
  COLLAPSE_SOUNDS,
  DEATH_SOUNDS,
  HIT_SOUNDS,
  IMPACT_SOUNDS,
  SHOT_SOUNDS,
} from './audio/events.js';
export {
  DEPLETED_SOUNDS,
  WORK_FRAME_RATE,
  WORK_STROKES,
  type StrokeWork,
  type WorkStroke,
} from './audio/work.js';
