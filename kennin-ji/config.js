import { original, fields } from './layout.js';
import { readAtmosphere } from '../garden-atlas/climate.js';
import { readSection } from '../garden-atlas/parameters.js';
export { original, fields };
export function validateConfig(value) {
  if (!value || value.version !== 1) throw Error('This viewer requires Kennin-ji layout version 1.');
  const clean = { version: 1, atmosphere: readAtmosphere(value.atmosphere) };
  for (const [name, schema] of Object.entries(fields)) clean[name] = readSection(value[name], schema, name);
  return clean;
}
