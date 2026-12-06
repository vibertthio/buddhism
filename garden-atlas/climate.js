import { readSection } from './parameters.js';

export const seasons = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const seasonField = { label: 'Season', options: seasons, fallback: 'summer' };
export const skies = {
  seasonal: 'Seasonal',
  clear: 'Clear sky',
  overcast: 'Overcast',
  mist: 'Morning mist',
  rain: 'Rain',
  snow: 'Snow',
};
export const atmosphereDefaults = { weather: 'seasonal', motion: 'auto' };
const atmosphereFields = {
  weather: { label: 'Weather', options: skies, fallback: 'seasonal' },
  motion: {
    label: 'Precipitation motion',
    options: { auto: 'System preference', playing: 'Playing', paused: 'Paused' },
    fallback: 'auto',
  },
};

export function readAtmosphere(value = atmosphereDefaults) {
  return readSection(value, atmosphereFields, 'atmosphere');
}

export function effectiveWeather(season, weather) {
  if (weather !== 'seasonal') return weather;
  return season === 'winter' ? 'snow' : 'clear';
}

export function sceneClimate(season, atmosphere) {
  return { season, weather: effectiveWeather(season, atmosphere.weather), motion: atmosphere.motion };
}

export function pausedMotion(motion, prefersReducedMotion) {
  return motion === 'paused' || (motion === 'auto' && prefersReducedMotion);
}

// A link sets the scene for this visit. Loading it never writes to the saved garden.
export function climateFromLink(config, seasonSection, search) {
  const params = new URLSearchParams(search);
  const season = params.get('season'),
    weather = params.get('weather');
  const hasSeason = Object.hasOwn(seasons, season),
    hasWeather = Object.hasOwn(skies, weather);
  if (!hasSeason && !hasWeather) return config;
  return {
    ...config,
    [seasonSection]: { ...config[seasonSection], ...(hasSeason ? { season } : {}) },
    atmosphere: { ...config.atmosphere, weather: hasWeather ? weather : 'seasonal' },
  };
}
