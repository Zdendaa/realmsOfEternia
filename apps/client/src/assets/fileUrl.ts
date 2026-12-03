import { createFileStore } from './fileStore';

export const fileStore = createFileStore(
  async (path) => {
    const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return response.blob();
  },
  (blob) => URL.createObjectURL(blob),
);

/** Where to read a file under `public/`: from memory once it is loaded. */
export const fileUrl = (path: string) =>
  fileStore.urlOf(path) ?? `${import.meta.env.BASE_URL}${path}`;
