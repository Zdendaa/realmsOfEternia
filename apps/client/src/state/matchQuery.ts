import { skirmishMapById } from '@roe/game-data';

/** Whether the page's address names a match to play or a save to load (else the setup screen shows). */
export const hasMatch = (query: string) => {
  const params = new URLSearchParams(query);
  const map = params.get('map');
  return (
    map === 'prototype' || (map !== null && skirmishMapById(map) !== null) || params.has('load')
  );
};
