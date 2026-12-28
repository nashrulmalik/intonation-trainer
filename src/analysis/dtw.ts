/** Pairs of matched frames, [index in a, index in b], from start to end. */
export type WarpPath = [number, number][];

/** Extra cost for holding one clip still while the other moves on. */
const HOLD_COST = 0.3;

const distance = (a: number[], b: number[]): number => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
};

/** Dynamic time warping: the cheapest way to match two sequences without reordering. */
export function dtw(a: number[][], b: number[][]): WarpPath {
  const rows = a.length;
  const cols = b.length;
  if (rows === 0 || cols === 0) return [];

  const total = new Float64Array(rows * cols);
  const step = new Uint8Array(rows * cols); // 0 = both advance, 1 = only a, 2 = only b
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const at = i * cols + j;
      const here = distance(a[i], b[j]);
      if (at === 0) {
        total[at] = here;
        continue;
      }
      const both = i > 0 && j > 0 ? total[at - cols - 1] : Infinity;
      const onlyA = i > 0 ? total[at - cols] + HOLD_COST : Infinity;
      const onlyB = j > 0 ? total[at - 1] + HOLD_COST : Infinity;
      const best = Math.min(both, onlyA, onlyB);
      total[at] = here + best;
      step[at] = best === both ? 0 : best === onlyA ? 1 : 2;
    }
  }

  const path: WarpPath = [];
  let i = rows - 1;
  let j = cols - 1;
  for (;;) {
    path.push([i, j]);
    if (i === 0 && j === 0) return path.reverse();
    const move = step[i * cols + j];
    if (move !== 2) i--;
    if (move !== 1) j--;
  }
}
