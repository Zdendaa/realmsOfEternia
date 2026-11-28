import { TECHNOLOGIES, type TechId } from '@roe/game-data';

/** "Requires Engineering": shown in place of what a locked button would do. */
export function LockNote({ tech, compact = false }: { tech: TechId; compact?: boolean }) {
  return (
    <span className="lock-note" title={`Research ${TECHNOLOGIES[tech].name} at a Library first.`}>
      {compact ? 'Needs' : 'Requires'} {TECHNOLOGIES[tech].name}
    </span>
  );
}
