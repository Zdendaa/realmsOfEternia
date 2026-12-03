/** Hands the player a save as a file. */
export function downloadSave(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[^\p{L}\p{N} _-]+/gu, '-').trim() || 'save'}.roesave`;
  link.click();
  // After the browser has started reading it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
