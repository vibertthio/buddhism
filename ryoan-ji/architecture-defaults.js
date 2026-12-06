// All dimensions are metres. Temple and pavilion heights run from floor to eaves.
export const architectureDefaults = {
  wall: {
    height: 1.45,
    thickness: 0.43,
    pattern: 'weathered',
    panelWidth: 2.7,
    roofOverhang: 0.33,
    roofRise: 0.37,
  },
  temple: { width: 25, depth: 10.8, height: 3.3, roofRise: 3.15, eaveDepth: 1.05 },
  veranda: { depth: 2.25, height: 0.65 },
  pavilion: { width: 2.7, depth: 9.3, height: 2.55, roofRise: 1.15 },
};
