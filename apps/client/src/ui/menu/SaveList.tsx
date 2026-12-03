import { SIMULATION_TICK_RATE } from '@roe/shared';
import { decodeSave, readSaveHead, type SaveIssue } from '@roe/sim';
import { useRef, useState, type ChangeEvent } from 'react';
import { CONTENTS } from '../../state/matchContents';
import { MANUAL_SLOTS, saveSlots, type SaveSlot } from '../../state/saveSlots';
import { downloadSave } from './downloadSave';

const ISSUES: Readonly<Record<SaveIssue, string>> = {
  notASave: 'That file is not a Realms of Eternia save.',
  damaged: 'That save is damaged and can’t be loaded.',
  version: 'That save is from another version of the game and can’t be loaded.',
};
const FULL = `All ${MANUAL_SLOTS} places are taken: delete a save first.`;

const clock = (tick: number) => {
  const seconds = Math.floor(tick / SIMULATION_TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function Row({
  slot,
  action,
  onPick,
  onDelete,
}: {
  slot: SaveSlot;
  action: string;
  onPick: () => void;
  onDelete: () => void;
}) {
  const { info } = slot;
  /** Deleting and overwriting can't be undone: they ask once. */
  const [asked, setAsked] = useState<'pick' | 'delete' | null>(null);
  const overwrites = action === 'Overwrite';
  return (
    <li className={slot.fits ? '' : 'is-unfit'}>
      <div>
        <strong>{info.name}</strong>
        <small>
          {info.mapName} · {clock(info.tick)} · {new Date(info.savedAt).toLocaleString()}
          {!slot.fits && ' · from another version'}
        </small>
      </div>
      <button
        type="button"
        className="selection-action"
        disabled={!slot.fits && !overwrites}
        onClick={() => (overwrites && asked !== 'pick' ? setAsked('pick') : onPick())}
      >
        {asked === 'pick' ? 'Sure?' : action}
      </button>
      <button
        type="button"
        className="selection-action"
        title="Download as a file"
        aria-label={`Download ${info.name}`}
        onClick={() => downloadSave(saveSlots.read(slot.id) ?? '', info.name)}
      >
        ⤓
      </button>
      <button
        type="button"
        className={`selection-action ${asked === 'delete' ? 'is-danger' : ''}`}
        title="Delete"
        aria-label={`Delete ${info.name}`}
        onClick={() => (asked === 'delete' ? onDelete() : setAsked('delete'))}
      >
        {asked === 'delete' ? 'Sure?' : '✕'}
      </button>
    </li>
  );
}

/** The saves to load, and loading one from a file. */
export function LoadList({ onLoad }: { onLoad: (id: string) => void }) {
  const [slots, setSlots] = useState(saveSlots.list);
  const [problem, setProblem] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const text = await input.files?.[0]?.text();
    input.value = '';
    if (text === undefined) return;
    const checked = decodeSave(text, CONTENTS);
    const id = saveSlots.freeSlot();
    if (!checked.ok) setProblem(ISSUES[checked.issue]);
    else if (id === null) setProblem(FULL);
    else if (!saveSlots.write(id, text)) setProblem('The browser has no room for it.');
    else onLoad(id);
  };

  return (
    <div className="save-list">
      {slots.length === 0 && <p>No saved games yet.</p>}
      <ul>
        {slots.map((slot) => (
          <Row
            key={slot.id}
            slot={slot}
            action="Load"
            onPick={() => onLoad(slot.id)}
            onDelete={() => {
              saveSlots.remove(slot.id);
              setSlots(saveSlots.list());
            }}
          />
        ))}
      </ul>
      {problem && (
        <p className="selection-issue" role="alert">
          {problem}
        </p>
      )}
      <input ref={file} type="file" accept=".roesave" hidden onChange={importFile} />
      <button type="button" className="selection-action" onClick={() => file.current?.click()}>
        Load from a file…
      </button>
    </div>
  );
}

/** Saving the running match: to a new place, over an older save, or as a file. */
export function SaveForm({
  suggested,
  save,
  asText,
}: {
  suggested: string;
  save: (id: string, name: string) => boolean;
  asText: (name: string) => string;
}) {
  const manual = () => saveSlots.list().filter((slot) => !slot.auto);
  const [slots, setSlots] = useState(manual);
  const [name, setName] = useState(suggested);
  const [note, setNote] = useState<string | null>(null);
  const write = (id: string | null) => {
    const title = name.trim() || suggested;
    if (id === null) return setNote(FULL);
    const ok = save(id, title);
    setNote(ok ? 'Saved.' : 'The browser has no room for it. Download it as a file instead.');
    setSlots(manual());
  };
  return (
    <div className="save-list">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          write(saveSlots.freeSlot());
        }}
      >
        <input
          type="text"
          aria-label="Name"
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="selection-action">
          Save
        </button>
      </form>
      {note && <p role="status">{note}</p>}
      <ul>
        {slots.map((slot) => (
          <Row
            key={`${slot.id}-${slot.info.savedAt}`}
            slot={slot}
            action="Overwrite"
            onPick={() => write(slot.id)}
            onDelete={() => {
              saveSlots.remove(slot.id);
              setSlots(manual());
            }}
          />
        ))}
      </ul>
      <button
        type="button"
        className="selection-action"
        onClick={() => {
          const text = asText(name.trim() || suggested);
          downloadSave(text, readSaveHead(text)?.info.name ?? suggested);
        }}
      >
        Download as a file
      </button>
    </div>
  );
}
