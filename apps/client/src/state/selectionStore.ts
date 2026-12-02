import type { EntityId } from '@roe/shared';
import { create } from 'zustand';

/** What the local player has selected. UI-only state: never sent to the server. */
interface SelectionStore {
  /** Selected units (own units only). */
  units: readonly EntityId[];
  /** Selected building, when no units are selected. */
  building: EntityId | null;
  selectUnits: (ids: readonly EntityId[]) => void;
  selectBuilding: (id: EntityId | null) => void;
  clear: () => void;
  /** The selected finished building the player asked to demolish: waiting for a confirm. */
  demolishAsked: EntityId | null;
  askDemolish: (id: EntityId | null) => void;
}

export const useSelectionStore = create<SelectionStore>()((set) => ({
  units: [],
  building: null,
  selectUnits: (ids) => set({ units: ids, building: null, demolishAsked: null }),
  selectBuilding: (id) => set({ units: [], building: id, demolishAsked: null }),
  clear: () => set({ units: [], building: null, demolishAsked: null }),
  demolishAsked: null,
  askDemolish: (id) => set({ demolishAsked: id }),
}));
