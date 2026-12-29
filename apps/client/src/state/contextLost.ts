import { create } from 'zustand';

/** Set when the browser takes the 3D view's graphics context away. */
export const useContextLost = create<{ lost: boolean }>()(() => ({ lost: false }));
