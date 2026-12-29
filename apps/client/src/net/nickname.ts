/** The name the others see. No account: it lives in this browser. */
import { cleanName } from '@roe/sim';
import { safeStorage } from '../state/safeStorage';

const KEY = 'roe.nickname';
const storage = safeStorage(() => window.localStorage);

/** The saved nickname, '' for none. */
export const savedNickname = () => cleanName(storage.getItem(KEY));

export const saveNickname = (name: string) => void storage.setItem(KEY, cleanName(name));
