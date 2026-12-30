import {
  buildingHealthOf,
  BUILDINGS,
  gateFor,
  towerOf,
  productionOf,
  RESOURCE_NODES,
  RESOURCES,
  researchesAt,
  tradesAt,
  trainsOf,
  UNITS,
  type ProductionDefinition,
  type ResourceId,
  buildingOfRole,
  isHallBuilding,
  isSerfKind,
  unitOfRole,
  type BuildingId,
  type FactionId,
  type UnitKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import {
  awaitsWorker,
  buildingMaxHealth,
  canRally,
  buildingStats,
  EMPTY_STOCK,
  fieldOf,
  isRipe,
  plotCount,
  missingResources,
  populationOf,
  type BuildingInstance,
  type CommandIssue,
  type WorkPhase,
} from '@roe/sim';
import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useSelectionStore } from '../state/selectionStore';
import { CostList } from './CostList';
import { DemolishAction } from './DemolishAction';
import { ISSUE_TEXT } from './issueText';
import { RallyActions } from './RallyActions';
import { RepairPanel } from './RepairPanel';
import { RESOURCE_ICONS } from './icons/resourceIcons';
import { MarketPanel } from './market/MarketPanel';
import { LibraryPanel } from './research/LibraryPanel';
import { useLocalFaction } from '../state/localFaction';
import { Upgraded } from './research/Upgraded';
import { useCompact } from '../state/layout';
import { SelectionFrame } from './SelectionFrame';
import { TrainingPanel } from './TrainingPanel';
import { UnitPanel } from './UnitPanel';
import { UpgradePanel } from './UpgradePanel';
import { ShrinePanel } from './shrine/ShrinePanel';
import { factionWords } from '../state/factionWords';

const GATE_MESSAGES: Partial<Record<CommandIssue, string>> = {
  damaged: 'Repair the segment before making it a gate.',
  notEnoughResources: 'Not enough resources.',
  gameOver: 'The game is over.',
};

/** What the recruit panel says, in the faction's words (its hall, its serf, its housing). */
const issueMessages = (faction: FactionId): Partial<Record<CommandIssue, string>> => ({
  unitLimit: `You already have ${UNITS[serfOf(faction)].maxPerPlayer} ${UNITS[serfOf(faction)].name.toLowerCase()}s.`,
  underConstruction: `The ${BUILDINGS[hallOf(faction)].name} is not finished yet.`,
  notOwner: 'This building belongs to someone else.',
  noHousing: `No free housing: build a ${BUILDINGS[housingOf(faction)].name.toLowerCase()} first.`,
  notEnoughResources: 'Not enough food.',
});

const serfOf = (faction: FactionId) => unitOfRole(faction, 'serf') as UnitKind;
const hallOf = (faction: FactionId) => buildingOfRole(faction, 'hall') as BuildingId;
const housingOf = (faction: FactionId) => buildingOfRole(faction, 'housing') as BuildingId;

/** Why recruiting is not possible right now (checked live, so the button can be disabled). */
function recruitBlocker(
  faction: FactionId,
  serfs: number,
  used: number,
  capacity: number,
  foodShort: boolean,
) {
  if (serfs >= UNITS[serfOf(faction)].maxPerPlayer) return 'unitLimit';
  if (used >= capacity) return 'noHousing';
  if (foodShort) return 'notEnoughResources';
  return null;
}

/**
 * Recruiting at the selected Town Hall: cost, population, and the reason when it isn't
 * possible (no free housing, not enough food). Re-renders only when those change.
 */
function TownHallActions({ buildingId }: { buildingId: number }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const summary = useGameStore((s) => {
    const { used, capacity } = populationOf(s.state, LOCAL_PLAYER);
    let serfs = 0;
    for (const u of s.state.units) if (isSerfKind(u.type) && u.ownerId === LOCAL_PLAYER) serfs++;
    return `${serfs},${used},${capacity}`;
  });
  const [serfs = 0, used = 0, capacity = 0] = summary.split(',').map(Number);
  const [rejected, setRejected] = useState<CommandIssue | null>(null);

  const faction = useLocalFaction();
  const unit = UNITS[serfOf(faction)];
  const cost = unit.cost;
  const blocker = recruitBlocker(
    faction,
    serfs,
    used,
    capacity,
    missingResources(stock, cost).length > 0,
  );
  const issue = blocker ?? rejected;

  const recruit = () => {
    const check = dispatch({ type: 'recruitSerf', buildingId });
    setRejected(check.ok ? null : (check.issues[0] ?? null));
  };

  return (
    <>
      <p className="selection-meta">
        {unit.name}s: {serfs} · population {used} / {capacity}
      </p>
      <div className="selection-action-row">
        <button
          type="button"
          className="selection-action"
          onClick={recruit}
          disabled={blocker !== null}
        >
          Recruit {unit.name.toLowerCase()}
        </button>
        <CostList cost={cost} stock={stock} />
      </div>
      {issue && (
        <p className="selection-issue">{issueMessages(faction)[issue] ?? ISSUE_TEXT[issue]}</p>
      )}
    </>
  );
}

/**
 * Delivered / needed material per resource of a site, as a compact string selector
 * ("wood:2:4,stone:0:2"), so the panel re-renders only when a delivery arrives.
 */
function SiteMaterials({ siteId, type }: { siteId: number; type: keyof typeof BUILDINGS }) {
  const summary = useGameStore((s) => {
    const delivered = s.state.construction[siteId]?.delivered ?? {};
    return Object.entries(BUILDINGS[type].cost)
      .map(([id, needed]) => `${id}:${delivered[id as ResourceId] ?? 0}:${needed}`)
      .join(',');
  });
  if (!summary) return null;
  return (
    <ul className="site-materials" aria-label="Materials delivered">
      {summary.split(',').map((entry) => {
        const [id, delivered, needed] = entry.split(':') as [ResourceId, string, string];
        return (
          <li
            key={id}
            className={delivered === needed ? 'is-complete' : ''}
            title={RESOURCES[id].name}
          >
            <img src={RESOURCE_ICONS[id]} alt={RESOURCES[id].name} width={14} height={14} />
            {delivered} / {needed}
          </li>
        );
      })}
    </ul>
  );
}

/** Progress, materials and builders of a selected construction site (re-renders only when they change). */
function SiteProgress({
  siteId,
  type,
  maxBuilders,
}: {
  siteId: number;
  type: keyof typeof BUILDINGS;
  maxBuilders: number;
}) {
  const faction = useLocalFaction();
  const percent = useGameStore((s) => {
    const progress = s.state.construction[siteId];
    return progress ? Math.floor((progress.workDone / progress.workRequired) * 100) : 100;
  });
  // Builders fetching material keep their place at the site.
  const builders = useGameStore(
    (s) =>
      s.state.units.filter(
        (u) => (u.task.kind === 'build' || u.task.kind === 'deliver') && u.task.siteId === siteId,
      ).length,
  );
  const compact = useCompact();
  return (
    <>
      <p className="selection-meta">Under construction: {percent}%</p>
      <SiteMaterials siteId={siteId} type={type} />
      <p className="selection-meta">
        Builders: {builders} / {maxBuilders}
        {builders === 0 &&
          (compact
            ? ` · select ${factionWords(faction).serfs} and tap the site`
            : ` · select ${factionWords(faction).serfs} and right-click the site`)}
      </p>
    </>
  );
}

/**
 * What a worker is doing, by production kind and phase; `{node}` and `{goods}` depend
 * on the building. Phases a kind never uses are left out.
 */
const WORK_PHASES: Record<ProductionDefinition['kind'], Partial<Record<WorkPhase, string>>> = {
  harvest: {
    waiting: 'Waiting: no {node}s within reach',
    toNode: 'Walking to a {node}',
    working: 'Harvesting a {node}',
    toBuilding: 'Bringing {goods} back',
    processing: 'Preparing {goods}',
    toStorage: 'Carrying {goods} to storage',
  },
  farm: {
    waiting: 'Waiting for the {goods} to ripen',
    toPlot: 'Walking to the next plot',
    sowing: 'Sowing',
    harvesting: 'Reaping {goods}',
    toStorage: 'Carrying {goods} to storage',
  },
  process: {
    waiting: 'Waiting for {input} in storage',
    fetching: 'Fetching {input} from storage',
    toBuilding: 'Bringing {input} in',
    processing: 'Making {goods} inside',
    toStorage: 'Carrying {goods} to storage',
  },
};

/** What a production building makes, for the worker texts. */
function workWords(production: ProductionDefinition) {
  const name = (id: ResourceId) => RESOURCES[id].name.toLowerCase();
  switch (production.kind) {
    case 'harvest':
      return {
        node: production.node,
        goods: name(RESOURCE_NODES[production.node].resource),
        input: '',
      };
    case 'farm':
      return { node: 'plot', goods: name(production.crop), input: '' };
    case 'process':
      return {
        node: '',
        goods: name(production.output.resource),
        input: name(production.input.resource),
      };
  }
}

/**
 * A field's cycle: plots sown or harvested, or the seconds until the crop is ripe
 * (re-renders when that text changes, at most once per second).
 */
function FieldProgress({ buildingId, type }: { buildingId: number; type: keyof typeof BUILDINGS }) {
  const plots = plotCount(type);
  const text = useGameStore((s) => {
    const field = fieldOf(s.state.fields, buildingId);
    switch (field.phase) {
      case 'sowing':
        return `Sowing: ${field.plotsDone} / ${plots} plots`;
      case 'harvesting':
        return `Harvest: ${field.plotsDone} / ${plots} plots`;
      case 'growing': {
        if (isRipe(field, s.state.tick)) return `Ripe: ready for harvest`;
        const seconds = Math.ceil((field.ripeAt - s.state.tick) / SIMULATION_TICK_RATE);
        return `Growing: ripe in ${seconds} s`;
      }
    }
  });
  return <p className="selection-meta">{text}</p>;
}

/**
 * The worker of a production building and what it does, or that it waits for housing
 * (re-renders when the phase changes).
 */
function WorkerStatus({ buildingId, type }: { buildingId: number; type: keyof typeof BUILDINGS }) {
  const faction = useLocalFaction();
  const phase = useGameStore((s) => {
    const worker = s.state.units.find(
      (u) => u.task.kind === 'work' && u.task.buildingId === buildingId,
    );
    if (worker?.task.kind === 'work') return worker.task.phase;
    const building = s.state.buildings.find((b) => b.id === buildingId);
    return building && awaitsWorker(building, s.state.units) ? 'awaitsHousing' : null;
  });
  const production = productionOf(type);
  if (!production) return null;
  if (!phase) return <p className="selection-meta">No worker</p>;
  if (phase === 'awaitsHousing') {
    return (
      <p className="selection-issue">
        Worker: waiting for housing. Build a {factionWords(faction).house} to make room.
      </p>
    );
  }
  const words = workWords(production);
  const text = (WORK_PHASES[production.kind][phase] ?? phase)
    .replace('{node}', words.node)
    .replace('{goods}', words.goods)
    .replace('{input}', words.input);
  return <p className="selection-meta">Worker: {text}</p>;
}

/** Panel for the current selection: units, or a building with its actions. */
export function SelectionPanel() {
  const unitIds = useSelectionStore((s) => s.units);
  if (unitIds.length > 0) return <UnitPanel ids={unitIds} />;
  return <BuildingSelection />;
}

/**
 * A building's health, once it is damaged or its owner's research has made it sturdier
 * ("+70 from research", on the finished building's health).
 */
function BuildingHealth({ building }: { building: BuildingInstance }) {
  const summary = useGameStore((s) => {
    const { research, construction } = s.state;
    const damage = s.state.buildingDamage[building.id] ?? 0;
    const bonus =
      buildingStats(research, building.ownerId, building.type).health -
      buildingHealthOf(building.type);
    if (damage === 0 && bonus === 0) return '';
    const max = buildingMaxHealth(research, building, construction[building.id]);
    return `${Math.max(0, max - damage)}/${max}/${bonus}`;
  });
  if (!summary) return null;
  const [left = 0, max = 1, bonus = 0] = summary.split('/').map(Number);
  return (
    <>
      <div className="unit-health" title={`Health ${left} / ${max}`}>
        <span style={{ width: `${(left / max) * 100}%` }} />
      </div>
      <p className="selection-meta">
        Health {left} / {max}
        {bonus > 0 && <span className="stat-bonus"> (+{bonus} from research)</span>}
      </p>
    </>
  );
}

/**
 * Turns the selected wall segment into a gate: its cost (what a segment still being built
 * gives back is not shown), and the reason when it isn't possible.
 */
function GateAction({ building }: { building: BuildingInstance }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const damaged = useGameStore((s) => (s.state.buildingDamage[building.id] ?? 0) > 0);
  const select = useSelectionStore((s) => s.selectBuilding);
  const [rejected, setRejected] = useState<CommandIssue | null>(null);
  const gate = gateFor(building.type);
  if (!gate) return null;

  const make = () => {
    // The gate gets the next id: keep it selected.
    const next = useGameStore.getState().state.nextEntityId;
    const check = dispatch({ type: 'makeGate', segmentId: building.id });
    setRejected(check.ok ? null : (check.issues[0] ?? null));
    if (check.ok) select(next);
  };
  const issue = damaged ? 'damaged' : rejected;
  return (
    <>
      <div className="selection-action-row">
        <button type="button" className="selection-action" onClick={make} disabled={damaged}>
          Make gate
        </button>
        <CostList cost={BUILDINGS[gate].cost} stock={stock} />
      </div>
      {issue && <p className="selection-issue">{GATE_MESSAGES[issue] ?? ISSUE_TEXT[issue]}</p>}
    </>
  );
}

/** How a tower fights, with what its owner's research adds. */
function TowerStats({ building }: { building: BuildingInstance }) {
  const { type, ownerId } = building;
  // The same object until research finishes (the lookup is cached).
  const tower = useGameStore((s) => buildingStats(s.state.research, ownerId, type).tower);
  const base = towerOf(type);
  if (!tower || !base) return null;
  const { attack, splash, slow, burn } = tower;
  const special = [
    attack.ignoresArmor && 'Goes through armor',
    splash && `Bursts over ${splash.radius} units`,
    burn && `Burns ${burn.damagePerSecond} a second for ${burn.seconds} s`,
    slow && `Slows to ${Math.round(slow.factor * 100)}% for ${slow.seconds} s`,
  ].filter(Boolean);
  return (
    <dl className="unit-stats">
      <dt>Damage</dt>
      <dd>
        <Upgraded base={base.attack.damage} value={attack.damage} />
      </dd>
      <dt>Shot every</dt>
      <dd>{attack.cooldown} s</dd>
      <dt>Range</dt>
      <dd>
        <Upgraded base={base.attack.range} value={attack.range} />
      </dd>
      {special.length > 0 && (
        <>
          <dt>Special</dt>
          <dd>{special.join(', ')}</dd>
        </>
      )}
    </dl>
  );
}

function BuildingSelection() {
  const buildingId = useSelectionStore((s) => s.building);
  const building = useGameStore((s) =>
    buildingId === null ? undefined : s.state.buildings.find((b) => b.id === buildingId),
  );
  if (!building) return null;

  const definition = BUILDINGS[building.type];
  const own = building.ownerId === LOCAL_PLAYER;
  return (
    // Keyed: what the panels remember belongs to one building.
    <SelectionFrame key={building.id} kind="building" title={definition.name}>
      <BuildingHealth building={building} />
      {building.status === 'construction' ? (
        <SiteProgress
          siteId={building.id}
          type={building.type}
          maxBuilders={definition.maxBuilders}
        />
      ) : (
        <>
          <p className="selection-meta">{definition.description}</p>
          {productionOf(building.type)?.kind === 'farm' && (
            <FieldProgress buildingId={building.id} type={building.type} />
          )}
          {own && <WorkerStatus buildingId={building.id} type={building.type} />}
        </>
      )}
      {own && building.status === 'complete' && <RepairPanel building={building} />}
      {building.type === 'shrine' && <ShrinePanel buildingId={building.id} />}
      {towerOf(building.type) && <TowerStats building={building} />}
      {own && towerOf(building.type) && building.status === 'complete' && (
        <UpgradePanel buildingId={building.id} type={building.type} />
      )}
      {own && gateFor(building.type) && <GateAction building={building} />}
      {own && isHallBuilding(building.type) && building.status === 'complete' && (
        <TownHallActions buildingId={building.id} />
      )}
      {own && building.status === 'complete' && trainsOf(building.type).length > 0 && (
        <TrainingPanel buildingId={building.id} type={building.type} />
      )}
      {own && canRally(building.type) && <RallyActions buildingId={building.id} />}
      {own && building.status === 'complete' && researchesAt(building.type) && (
        <LibraryPanel buildingId={building.id} />
      )}
      {own && building.status === 'complete' && tradesAt(building.type) && (
        <MarketPanel buildingId={building.id} />
      )}
      {own && <DemolishAction building={building} />}
    </SelectionFrame>
  );
}
