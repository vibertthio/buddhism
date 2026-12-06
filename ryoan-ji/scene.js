import { sceneClimate } from '../garden-atlas/climate.js';
import { createAtlasViewer } from '../garden-atlas/scene.js';
import { createGarden } from './garden.js';
import { createArchitecture } from './architecture.js';
import { createPond } from './pond.js';
import { createCourtyard } from './courtyard.js';
import { createEnvironment } from './environment.js';
import { createNavigation } from './navigation.js';

const builders = [
  { name: 'garden', keys: ['garden', 'stones', 'sand', 'moss'], build: createGarden },
  {
    name: 'architecture',
    keys: ['garden', 'temple', 'pavilion', 'veranda', 'wall'],
    build: createArchitecture,
  },
  {
    name: 'courtyard',
    keys: ['garden', 'temple', 'pavilion', 'veranda', 'basin', 'kuri'],
    build: createCourtyard,
  },
  {
    name: 'pond',
    keys: [
      'pond',
      'garden',
      'environment.seed',
      'environment.treeHeight',
      'basin',
      'veranda',
      'temple',
      'kuri',
      'pavilion',
    ],
    build: createPond,
  },
  {
    name: 'woodland',
    keys: ['garden', 'temple', 'pavilion', 'veranda', 'environment', 'pond', 'basin', 'kuri'],
    build: createEnvironment,
  },
];
const site = {
  firstStation: 'veranda',
  getClimate: (config) => sceneClimate(config.environment.season, config.atmosphere),
  navigation: createNavigation,
  builders,
  shadowFrame({ garden, temple, basin, pond }, view) {
    if (view === 'pond')
      return {
        size: Math.max(pond.width * 0.6, pond.depth * 0.85),
        z: -garden.depth / 2 - pond.setback - pond.depth / 2,
      };
    return {
      size: Math.max(
        garden.width * 0.8,
        temple.width * 0.85,
        garden.depth * 0.7 + temple.depth + basin.courtDepth,
        22
      ),
      z: garden.depth * 0.27,
    };
  },
};
export const createViewer = (options) => createAtlasViewer(options, site);
