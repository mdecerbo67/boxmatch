import { BoxSize, MatchResult } from './types';

/** Returns all 6 axis-aligned orientations of a box/item. */
function permutations(a: number, b: number, c: number): [number, number, number][] {
  return [
    [a, b, c], [a, c, b],
    [b, a, c], [b, c, a],
    [c, a, b], [c, b, a],
  ];
}

/**
 * Find all boxes that can fit the padded item (in any orientation),
 * sorted by wasted volume ascending.
 *
 * @param itemL  - item length (inches)
 * @param itemW  - item width (inches)
 * @param itemH  - item height (inches)
 * @param padding - padding per side (inches)
 * @param boxes  - available box inventory
 * @returns sorted array of MatchResult; first entry has bestMatch = true
 */
export function matchBoxes(
  itemL: number,
  itemW: number,
  itemH: number,
  padding: number,
  boxes: BoxSize[]
): MatchResult[] {
  // Padded item dimensions
  const lp = itemL + 2 * padding;
  const wp = itemW + 2 * padding;
  const hp = itemH + 2 * padding;
  const paddedVolume = lp * wp * hp;

  const results: MatchResult[] = [];

  for (const box of boxes) {
    // Skip boxes with no stock
    if (box.quantity <= 0) continue;

    // Check all 6 orientations of the padded item against the fixed box
    const fits = permutations(lp, wp, hp).some(
      ([a, b, c]) => box.l >= a && box.w >= b && box.h >= c
    );

    if (fits) {
      const boxVolume = box.l * box.w * box.h;
      results.push({
        box,
        vWaste: boxVolume - paddedVolume,
        bestMatch: false,
      });
    }
  }

  // Sort by wasted volume ascending (tightest fit first)
  results.sort((a, b) => a.vWaste - b.vWaste);

  if (results.length > 0) {
    results[0].bestMatch = true;
  }

  return results;
}
