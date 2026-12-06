import { fields, original, validateConfig } from './config.js';
import { createParameterEditor } from '../garden-atlas/editor.js';
const labels = {
  garden: 'Gravel bed',
  sand: 'Raking',
  moss: 'Moss islands',
  wall: 'Earthen walls',
  temple: 'Abbot’s hall',
  veranda: 'Viewing veranda',
  pavilion: 'Wooden pavilion',
  environment: 'Woodland',
  pond: 'Kyōyōchi Pond',
  kuri: 'Kuri entrance hall',
  basin: 'Tsukubai court',
};

const tabs = {
  garden: ['garden', 'sand', 'moss', 'pond', 'environment'],
  buildings: ['veranda', 'temple', 'pavilion', 'wall', 'basin', 'kuri'],
};
function onFieldChange(draft, key, name, previous, value) {
  if (key !== 'garden' || !Number.isFinite(previous) || previous <= 0) return;
  const axis = name === 'width' ? 'x' : 'z';
  draft.stones.forEach((s) => {
    s[axis] = +((s[axis] * value) / previous).toFixed(4);
  });
}
export const createEditor = (...args) =>
  createParameterEditor(
    { fields, labels, tabs, original, validateConfig, filename: 'ryoan-ji.json', onFieldChange },
    ...args
  );
