import {
  BUILDING_CATEGORIES,
  buildingFacts,
  BUILDINGS,
  buildingRequirementOf,
  depositOf,
  isWall,
  RESOURCES,
  TECHNOLOGIES,
  type BuildingCategory,
  type BuildingDefinition,
  type BuildingId,
  type ResourceAmounts,
  FACTIONS,
  type FactionId,
} from '@roe/game-data';
import { atLimit, EMPTY_STOCK, missingResources, type CommandIssue } from '@roe/sim';
import { useMemo } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useInputStore } from '../state/inputStore';
import { usePlacementStore } from '../state/placementStore';
import { WallHint } from './WallHint';
import { PLACEMENT_MESSAGES } from './placementMessages';
import { missingTech, useResearched } from './research/useResearch';
import { useLocalFaction } from '../state/localFaction';
import { IconTile } from './tiles/IconTile';
import { InfoCard } from './tiles/InfoCard';

const BUILDABLE = (Object.keys(BUILDINGS) as BuildingId[]).filter((id) => BUILDINGS[id].buildable);

/** The menu's groups: what `faction` may build, by category. */
const groupsOf = (faction: FactionId) =>
  (Object.keys(BUILDING_CATEGORIES) as BuildingCategory[]).map((category) => ({
    category,
    buildings: BUILDABLE.filter(
      (id) =>
        (BUILDINGS[id] as BuildingDefinition).category === category &&
        (FACTIONS[faction].buildings as readonly string[]).includes(id),
    ),
  }));

/** "Not enough wood and stone" for the resources the stock can't cover. */
function shortageMessage(building: BuildingId, stock: Readonly<ResourceAmounts>) {
  const names = missingResources(stock, BUILDINGS[building].cost).map((id) =>
    RESOURCES[id].name.toLowerCase(),
  );
  if (names.length === 0) return PLACEMENT_MESSAGES.notEnoughResources;
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `Not enough ${list}`;
}

function issueMessage(issue: CommandIssue, building: BuildingId, stock: Readonly<ResourceAmounts>) {
  if (issue === 'notEnoughResources') return shortageMessage(building, stock);
  const requires = buildingRequirementOf(building);
  if (issue === 'locked' && requires) return `Requires ${TECHNOLOGIES[requires].name}`;
  if (issue === 'limitReached') return `You already have a ${BUILDINGS[building].name}`;
  const deposit = depositOf(building);
  if (issue === 'deposit' && deposit) {
    return `Must be built on ${deposit === 'iron' ? 'an iron' : 'a gold'} deposit`;
  }
  return issue in PLACEMENT_MESSAGES
    ? PLACEMENT_MESSAGES[issue as keyof typeof PLACEMENT_MESSAGES]
    : 'Cannot build here';
}

/** The buildings the local player can't have more of, as one string ("library"). */
const useAtLimit = () =>
  useGameStore((s) => BUILDABLE.filter((id) => atLimit(s.state, LOCAL_PLAYER, id)).join());

/** One building of the menu. */
function BuildingTile({ id, full }: { id: BuildingId; full: boolean }) {
  const selected = usePlacementStore((s) => s.selected === id);
  const select = usePlacementStore((s) => s.select);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const done = useResearched();
  const { name, description, cost, buildTime } = BUILDINGS[id];
  const requires = buildingRequirementOf(id);
  return (
    <IconTile
      icon={`buildings/${id}`}
      name={name}
      side="top"
      locked={missingTech(done, requires) !== null}
      disabled={full}
      short={full ? undefined : missingResources(stock, cost)[0]}
      badge={depositOf(id)}
      selected={selected}
      onClick={() => select(selected ? null : id)}
      tip={
        <InfoCard
          name={name}
          description={description}
          price={{ cost, stock, seconds: buildTime }}
          action="to build"
          facts={buildingFacts(id)}
          requires={requires ? [requires] : []}
          note={full && "You can't have more of these."}
        />
      }
    />
  );
}

/**
 * Construction panel: pick a building, then place it in the world. Placing pays the cost
 * from the stock. Every building is in sight, grouped by what it is for.
 */
export function ConstructionMenu() {
  const faction = useLocalFaction();
  const groups = useMemo(() => groupsOf(faction), [faction]);
  const selected = usePlacementStore((s) => s.selected);
  const feedback = usePlacementStore((s) => s.feedback);
  const touch = useInputStore((s) => s.touch);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const atLimitNow = useAtLimit().split(',');

  const firstIssue = feedback && !feedback.ok ? feedback.issues[0] : undefined;

  return (
    <section className="hud-panel construction-menu" aria-label="Construction">
      {selected && isWall(selected) && <WallHint building={selected} />}
      {selected && !isWall(selected) && (
        <p className={`placement-hint ${firstIssue ? 'is-invalid' : ''}`} role="status">
          {firstIssue
            ? issueMessage(firstIssue, selected, stock)
            : touch
              ? 'Drag the building to move it, or tap a spot · then ✓ Place'
              : 'Click to build · R rotate · Shift+click build more · Esc cancel'}
        </p>
      )}
      <div className="construction-groups">
        {groups.map(({ category, buildings }) => (
          <section key={category} aria-label={BUILDING_CATEGORIES[category]}>
            <h2>{BUILDING_CATEGORIES[category]}</h2>
            <ul className="construction-list">
              {buildings.map((id) => (
                <li key={id}>
                  <BuildingTile id={id} full={atLimitNow.includes(id)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
