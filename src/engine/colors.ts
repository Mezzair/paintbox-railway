import type { Color } from './types';

// A colour is a set of primaries: R=1, Y=2, B=4.
const BITS: Record<Color, number> = { R: 1, Y: 2, B: 4, O: 3, P: 5, G: 6, K: 7 };
const FROM_BITS: Color[] = ['K', 'R', 'Y', 'O', 'B', 'P', 'G', 'K'];

/** Blending is the union of primaries, so it is order-independent. */
export function mix(a: Color, b: Color): Color {
  return FROM_BITS[BITS[a] | BITS[b]];
}

/** A two-primary blend separates into its primaries; anything else duplicates. */
export function split(c: Color): [Color, Color] {
  const bits = BITS[c];
  const parts = [1, 2, 4].filter((p) => bits & p);
  return parts.length === 2 ? [FROM_BITS[parts[0]], FROM_BITS[parts[1]]] : [c, c];
}
