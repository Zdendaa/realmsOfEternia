import { isWorkerKind } from '@roe/game-data';
import type { Camera } from 'three';
import { unitAt } from '../render/picking/screenPick';
import { renderedUnits } from '../render/units/renderedUnits';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useWorkerHintStore } from '../state/workerHintStore';
import { workerHintText } from './workerHintText';

/** If an own worker is drawn under client point (x, y), says why it can't be selected. */
export function showWorkerHint(element: HTMLElement, camera: Camera, x: number, y: number) {
  const { units, buildings } = useGameStore.getState().state;
  const workers = units.filter(
    (u) => u.ownerId === LOCAL_PLAYER && isWorkerKind(u.type) && !renderedUnits.get(u.id)?.inside,
  );
  const ids = workers.map((u) => u.id);
  const id = unitAt(ids, camera, element.getBoundingClientRect(), x, y);
  const worker = workers.find((u) => u.id === id);
  if (worker) useWorkerHintStore.getState().show(workerHintText(worker, buildings));
}
