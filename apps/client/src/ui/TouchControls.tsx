import { isWall } from '@roe/game-data';
import { useEffect, type ReactNode } from 'react';
import { pressEscape } from '../input/escape';
import { rallyBuilding, startRally } from '../input/rally';
import { selectionKinds } from '../input/selectionKinds';
import { stopSelected } from '../input/selectionActions';
import { placeCandidate } from '../input/usePlacementInput';
import { commitWall } from '../render/placement/wallLine';
import { useCommandModeStore } from '../state/commandModeStore';
import { useGameStore } from '../state/gameStore';
import { trackPointerType, useInputStore } from '../state/inputStore';
import { usePlacementStore } from '../state/placementStore';
import { useSelectionStore } from '../state/selectionStore';

function Action(props: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  cancel?: boolean;
  children: ReactNode;
}) {
  const { onClick, active, disabled, cancel, children } = props;
  return (
    <button
      type="button"
      className={`selection-action ${active ? 'is-active' : ''}`}
      aria-pressed={active}
      disabled={disabled}
      data-touch-cancel={cancel ? '' : undefined}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Place, Rotate and Cancel for the building tool; a wall is drawn, then confirmed. */
function BuildActions() {
  const selected = usePlacementStore((s) => s.selected);
  const ok = usePlacementStore((s) => s.feedback?.ok ?? false);
  const line = usePlacementStore((s) => s.line);
  const keep = useInputStore((s) => s.keepPlacing);
  const { select, rotate, setLine } = usePlacementStore.getState();
  if (!selected) return null;
  if (isWall(selected)) {
    return (
      <>
        <Action
          disabled={!line}
          onClick={() => {
            if (line && commitWall(selected, line.from, line.to)) setLine(null);
          }}
        >
          ✓ Build
        </Action>
        <Action onClick={() => (line ? setLine(null) : select(null))}>
          {line ? '✕ Drop line' : '✕ Done'}
        </Action>
      </>
    );
  }
  return (
    <>
      {/* Stays clickable when the spot is bad: the click says why, as with the mouse. */}
      <Action active={ok} onClick={() => placeCandidate(keep)}>
        ✓ Place
      </Action>
      <Action onClick={rotate}>⟳ Rotate</Action>
      <Action active={keep} onClick={() => useInputStore.setState({ keepPlacing: !keep })}>
        Keep placing
      </Action>
      <Action onClick={() => select(null)}>✕ Cancel</Action>
    </>
  );
}

/** What a keyboard and a right button do with a selection, as buttons. */
function SelectionActions() {
  const units = useSelectionStore((s) => s.units);
  const building = useSelectionStore((s) => s.building);
  const mode = useCommandModeStore((s) => s.mode);
  const boxArmed = useInputStore((s) => s.boxArmed);
  const adding = useInputStore((s) => s.adding);
  const fighters = useGameStore(() => selectionKinds(units).fighters);
  // The panel's own button can be below the fold on a phone.
  const rallies = useGameStore(() => building !== null && rallyBuilding() !== null);
  if (mode === 'ability') {
    return (
      <Action cancel onClick={() => useCommandModeStore.getState().setMode(null)}>
        ✕ Cancel
      </Action>
    );
  }
  const selected = units.length > 0 || building !== null;
  return (
    <>
      <Action active={boxArmed} onClick={() => useInputStore.setState({ boxArmed: !boxArmed })}>
        Box
      </Action>
      {rallies && (
        <Action
          active={mode === 'rally'}
          onClick={() => (mode ? useCommandModeStore.getState().setMode(null) : startRally())}
        >
          Rally
        </Action>
      )}
      {units.length > 0 && (
        <>
          <Action active={adding} onClick={() => useInputStore.setState({ adding: !adding })}>
            Add/remove
          </Action>
          {fighters && (
            <Action
              active={mode === 'attackMove'}
              onClick={() => useCommandModeStore.getState().setMode(mode ? null : 'attackMove')}
            >
              Attack-move
            </Action>
          )}
          <Action onClick={stopSelected}>Stop</Action>
        </>
      )}
      {(selected || mode !== null || boxArmed || adding) && (
        <Action
          onClick={() => {
            useInputStore.setState({ boxArmed: false, adding: false });
            if (selected || mode !== null) pressEscape();
          }}
        >
          ✕
        </Action>
      )}
    </>
  );
}

/** The bar of buttons shown while the game is played by touch. */
export function TouchControls() {
  useEffect(trackPointerType, []);
  const touch = useInputStore((s) => s.touch);
  const placing = usePlacementStore((s) => s.selected !== null);
  if (!touch) return null;
  return (
    <div className="touch-bar" role="toolbar" aria-label="Touch controls">
      {placing ? <BuildActions /> : <SelectionActions />}
    </div>
  );
}
