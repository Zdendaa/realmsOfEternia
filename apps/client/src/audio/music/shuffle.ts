/**
 * A shuffled order over `count` items: every one comes once per round, and a new round
 * never starts with the item the last one ended on. Cosmetic randomness of the client.
 */
export function createShuffle(count: number, random: () => number): () => number {
  let round: number[] = [];
  let last = -1;
  return () => {
    if (round.length === 0) {
      round = Array.from({ length: count }, (_, i) => i);
      for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [round[i], round[j]] = [round[j] as number, round[i] as number];
      }
      if (count > 1 && round[0] === last) {
        const j = 1 + Math.floor(random() * (count - 1));
        [round[0], round[j]] = [round[j] as number, round[0] as number];
      }
    }
    last = round.shift() as number;
    return last;
  };
}
