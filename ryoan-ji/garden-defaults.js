// One unit is one metre. From the north veranda, +x is right and +z is near.
// The plan positions approximate Exton's diagram in Benfall (2020), fig. 8.
// Footprints, heights and outlines are interpretive.
const stone = (group, x, z, width, depth, height, rotation, seed, moss = true) =>
  ({ group, x, z, width, depth, height, rotation, seed, moss });

export const gardenDefaults = {
  garden: { width: 25, depth: 10 },
  sand: { pattern: 'ryoanji', spacing: 0.12, angle: 0, islandWidth: 0.78, perimeterWidth: 0.62 },
  moss: { enabled: true, margin: 0.24, style: 'islands' },
  stones: [
    stone(1, -11.14,  0.08, 0.71, 0.36, 0.20,  14, 72, false),
    stone(1, -10.58, -0.67, 0.75, 0.42, 0.48, -35, 35),
    stone(1,  -9.63, -0.61, 1.32, 1.06, 1.19, -21, 14),
    stone(1,  -8.62, -0.45, 0.69, 0.43, 0.38, -40, 41),
    stone(1,  -7.71, -0.17, 0.75, 0.45, 0.16, -17, 84, false),
    stone(2,  -3.90, -3.60, 0.68, 0.40, 0.32,  36, 17),
    stone(2,  -2.70, -3.97, 1.75, 0.49, 0.61,   7, 53),
    stone(3,   2.70, -1.17, 0.83, 0.68, 0.92,  10, 31),
    stone(3,   3.53, -1.45, 0.82, 0.49, 0.35, -13, 80),
    stone(3,   3.56, -0.89, 0.75, 0.41, 0.23, -27, 13),
    stone(4,   6.35, -2.51, 1.13, 0.69, 0.48,  17, 62),
    stone(4,   7.41, -2.41, 0.62, 0.49, 0.67,  -8, 64),
    stone(5,   6.47,  2.07, 0.62, 0.40, 0.21, -59, 96),
    stone(5,   7.33,  1.54, 1.75, 0.70, 0.81,  -9, 38),
    stone(5,   8.24,  1.32, 0.79, 0.38, 0.28, -28, 89),
  ],
};
