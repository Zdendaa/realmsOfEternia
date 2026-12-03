import { DefaultLoadingManager } from 'three';
import { fileStore } from './fileUrl';

// Models are named by their address everywhere; the loader reads them from memory.
// `Game` imports this first: the renderers start loading as soon as they are imported.
DefaultLoadingManager.setURLModifier(
  (url) => fileStore.urlOf(url.slice(import.meta.env.BASE_URL.length)) ?? url,
);
