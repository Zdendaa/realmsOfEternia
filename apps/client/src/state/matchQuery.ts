/** Whether the page's address names a match to play or a save to load (else the setup screen shows). */
export const hasMatch = (query: string) => {
  const params = new URLSearchParams(query);
  const map = params.get('map');
  return map === 'skirmish' || map === 'prototype' || params.has('load');
};
