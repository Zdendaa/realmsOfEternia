const KEY = 'roe.debug.stuck';

/**
 * `?debug=stuck` switches the stuck-unit check on for this browser (remembered, because a
 * match with a friend starts from the menu), `?debug=off` switches it off.
 */
function read(): boolean {
  if (typeof window === 'undefined') return false;
  const asked = new URLSearchParams(window.location.search).get('debug');
  try {
    if (asked === 'stuck') localStorage.setItem(KEY, '1');
    if (asked === 'off') localStorage.removeItem(KEY);
    return localStorage.getItem(KEY) === '1';
  } catch {
    return asked === 'stuck';
  }
}

export const STUCK_CHECK = read();
