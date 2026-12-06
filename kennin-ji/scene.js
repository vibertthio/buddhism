import { createSiteNavigation } from '../garden-atlas/navigation.js';
import { createAtlasViewer } from '../garden-atlas/scene.js';
import { createKenninji } from './world.js';
import { fields, siteLayout, stations, viewpoint, walkHeight } from './layout.js';

const route = {
  stations,
  viewpoint,
  walkHeight,
  orbitLimit: () => 340,
  walkLimit: (config) => siteLayout(config).sanmon.z + 44,
  frameChanged: (previous, next) =>
    Object.keys(fields).some((section) =>
      Object.keys(fields[section]).some(
        (key) => key !== 'season' && previous[section][key] !== next[section][key]
      )
    ),
};
const site = {
  firstStation: 'choon',
  far: 420,
  fogDensity: 0.004,
  navigation: (options) => createSiteNavigation({ ...options, route }),
  builders: [{ name: 'precinct', keys: Object.keys(fields), build: createKenninji }],
  shadowFrame(config, station) {
    const layout = siteLayout(config);
    if (station === 'plan') return { x: layout.axis, z: layout.sanmon.z * 0.44, size: layout.sanmon.z * 0.8 };
    const { x, z, width, depth } = layout[station];
    return { x, z, size: Math.max(width, depth) * 0.76 + 8 };
  },
};
export const createViewer = (options) => createAtlasViewer(options, site);
