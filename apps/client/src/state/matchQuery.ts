/** Whether the page's address names a match to play (else the setup screen shows). */
export const hasMatch = (query: string) => {
  const map = new URLSearchParams(query).get('map');
  return map === 'skirmish' || map === 'prototype';
};
