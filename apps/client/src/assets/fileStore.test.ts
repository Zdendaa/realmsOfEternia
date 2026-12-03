import { expect, it } from 'vitest';
import { createFileStore } from './fileStore';

const FILES = ['a', 'b', 'c'].map((path) => ({ path, bytes: 10 }));

it('loads every file once, and after a failure only what is missing', async () => {
  let online = false;
  const asked: string[] = [];
  const store = createFileStore(
    (path) => {
      asked.push(path);
      return path === 'b' && !online
        ? Promise.reject(new Error('offline'))
        : Promise.resolve(new Blob([path]));
    },
    () => 'blob:x',
  );
  await expect(store.load(FILES, () => {})).rejects.toThrow('offline');
  expect(store.urlOf('b')).toBeUndefined();

  online = true;
  asked.length = 0;
  const progress: number[] = [];
  await store.load(FILES, (share) => progress.push(share));
  expect(asked).toEqual(['b']);
  expect(progress.at(-1)).toBe(1);
  expect(store.urlOf('b')).toBe('blob:x');
});
