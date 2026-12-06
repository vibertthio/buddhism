import { gardenDefaults } from './garden-defaults.js';
import { architectureDefaults } from './architecture-defaults.js';
import { environmentDefaults } from './environment-defaults.js';

import { courtyardDefaults } from './courtyard-defaults.js';
import { pondDefaults } from './pond-defaults.js';

export const original = {
  version: 1,
  ...gardenDefaults,
  ...architectureDefaults,
  ...environmentDefaults,
  ...courtyardDefaults,
  ...pondDefaults,
};
const numeric = (label, min, max, unit = 'm', step = 0.01) => ({ label, min, max, unit, step });
const choice = (label, options) => ({ label, options });
const seed = () => numeric('Shape seed', 1, 2147483646, '', 1);
export const fields = {
  garden: { width: numeric('Width', 12, 48), depth: numeric('Depth', 5, 25) },
  sand: {
    pattern: choice('Rake pattern', { islands: 'Island contours', parallel: 'Parallel lines', waves: 'Waves' }),
    spacing: numeric('Ridge spacing', 0.08, 0.65),
    angle: numeric('Rake angle', -360, 360, '°'),
  },
  moss: { enabled: { label: 'Grow moss', boolean: true }, margin: numeric('Moss margin', 0.02, 1.2) },
  stone: {
    group: numeric('Group', 1, 32, '', 1),
    x: numeric('Position X', -24, 24),
    z: numeric('Position Z', -12.5, 12.5),
    width: numeric('Width', 0.1, 5),
    depth: numeric('Depth', 0.1, 4),
    height: numeric('Height', 0.06, 4),
    rotation: numeric('Rotation', -360, 360, '°'),
    seed: seed(),
  },
  wall: {
    height: numeric('Wall height', 0.55, 3.5),
    thickness: numeric('Wall thickness', 0.16, 1.25),
    pattern: choice('Wall finish', {
      weathered: 'Weathered earth',
      strata: 'Layered earth',
      plain: 'Plain plaster',
    }),
    panelWidth: numeric('Panel width', 1, 6),
    roofOverhang: numeric('Cap overhang', 0.05, 0.85),
    roofRise: numeric('Cap rise', 0.1, 0.9),
  },
  veranda: { depth: numeric('Deck depth', 1, 5), height: numeric('Floor height', 0.25, 1.6) },
  temple: {
    width: numeric('Hall width', 10, 45),
    depth: numeric('Hall depth', 5, 20),
    height: numeric('Eave height', 2.2, 6),
    roofRise: numeric('Roof rise', 1, 6),
    eaveDepth: numeric('Eave depth', 0.3, 2.5),
  },
  pavilion: {
    width: numeric('Width', 1.5, 6),
    depth: numeric('Depth', 4, 18),
    height: numeric('Eave height', 2, 5),
    roofRise: numeric('Roof rise', 0.4, 3),
  },
  basin: {
    diameter: numeric('Basin diameter', 0.45, 1.75),
    height: numeric('Basin height', 0.25, 0.95),
    courtDepth: numeric('Court depth', 3, 8),
  },
  kuri: {
    width: numeric('Width', 4.5, 13),
    depth: numeric('Depth', 5, 15),
    height: numeric('Eave height', 2.8, 6.2),
    roofRise: numeric('Roof rise', 1.8, 5.5),
  },
  pond: {
    width: numeric('Pond width', 28, 72),
    depth: numeric('Pond depth', 16, 40),
    setback: numeric('Distance from court', 12, 34),
    bridgeWidth: numeric('Bridge width', 1.2, 3),
  },
  environment: {
    treeHeight: numeric('Tree height', 4, 18),
    treeSetback: numeric('Tree setback', 2, 12),
    seed: { ...seed(), label: 'Woodland seed' },
  },
};

function readSection(value, schema, location) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Missing ' + location + '.');
  const result = {};
  for (const [key, field] of Object.entries(schema)) {
    const item = value[key];
    const name = location + '.' + key;
    if (field.options) {
      if (typeof item !== 'string' || !Object.hasOwn(field.options, item))
        throw Error('Choose a supported value for ' + name + '.');
    } else if (field.boolean) {
      if (typeof item !== 'boolean') throw Error(name + ' must be true or false.');
    } else {
      if (
        !Number.isFinite(item) ||
        item < field.min ||
        item > field.max ||
        (field.step === 1 && !Number.isInteger(item))
      ) {
        throw Error(
          name +
            ' must be ' +
            (field.step === 1 ? 'an integer' : 'a number') +
            ' between ' +
            field.min +
            ' and ' +
            field.max +
            '.'
        );
      }
    }
    result[key] = item;
  }
  return result;
}

export function validateConfig(value) {
  if (value?.version !== 1) throw Error('This editor expects a version 1 garden layout.');
  const result = { version: 1 };
  for (const [key, schema] of Object.entries(fields)) {
    if (key !== 'stone') result[key] = readSection(value[key], schema, key);
  }
  if (!Array.isArray(value.stones) || value.stones.length < 1 || value.stones.length > 48)
    throw Error('Use between 1 and 48 stones.');
  result.stones = value.stones.map((stone, index) => {
    const resultStone = readSection(stone, fields.stone, 'Stone ' + (index + 1));
    if (Math.abs(stone.x) > result.garden.width / 2 || Math.abs(stone.z) > result.garden.depth / 2) {
      throw Error('Stone ' + (index + 1) + ' must sit inside the gravel bed.');
    }
    return resultStone;
  });
  return result;
}
