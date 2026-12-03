/** Every model, sound and icon under `public/`, with its size in bytes (`build/gameFiles.ts`). */
declare module 'virtual:game-files' {
  const files: readonly (readonly [path: string, bytes: number])[];
  export default files;
}
