import { noise } from '../ryoan-ji/architecture.js';

// Local height in the Chōon-tei court, shared by the carpet and fallen leaves.
export function mossHeight(area, x, z, n = noise(x * 1.12 + 5, z * 1.1 + 21)) {
  const u = x / area.width,
    v = z / area.depth;
  const edge = Math.min(area.width / 2 - Math.abs(x), area.depth / 2 - Math.abs(z));
  return (
    0.018 +
    Math.min(Math.max(0, edge / 0.48), 1) * (0.035 + 0.08 * n + 0.15 * Math.exp(-(u * u * 8 + v * v * 10)))
  );
}
