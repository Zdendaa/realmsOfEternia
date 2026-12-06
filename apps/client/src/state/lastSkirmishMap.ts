import { skirmishMapById } from '@roe/game-data';
import { safeStorage } from './safeStorage';
import { DEFAULT_SKIRMISH_MAP } from './skirmishForm';

const KEY = 'roe.skirmishMap.v1';
const storage = safeStorage(() => window.localStorage);

/** The skirmish map the player chose last (a known id), else Four Corners. */
export function lastSkirmishMap(): string {
  const id = storage.getItem(KEY);
  return typeof id === 'string' && skirmishMapById(id) ? id : DEFAULT_SKIRMISH_MAP;
}

/** Remembers the skirmish map the player chose. */
export const rememberSkirmishMap = (id: string) => void storage.setItem(KEY, id);
