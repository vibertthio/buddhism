import { setupViewerUI } from '../garden-atlas/viewer-ui.js';
import { createParameterEditor } from '../garden-atlas/editor.js';
import { fields, original, validateConfig } from './config.js';
import { places } from './stations.js';
import { createPlan } from './plan.js';
const storageKey = 'kyoto-garden-atlas.kenninji.v1';
let config = validateConfig(original);
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) config = validateConfig(JSON.parse(saved));
} catch {
  /* Use the published precinct if local storage is unavailable or out of date. */
}
const getConfig = () => structuredClone(config);
const plan = createPlan(document.querySelector('#precinct-plan'), (name) => ui.setView(name));
function describe(name) {
  plan(config, name);
  document.querySelector('#place-title').textContent = places[name][2];
  document.querySelector('#place-note').textContent = places[name][3];
}
const ui = setupViewerUI({ views: places, first: 'choon', onView: describe });
function refresh() {
  describe(ui.current);
  document
    .querySelectorAll('[data-season]')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.season === config.choon.season))
    );
}
function setConfig(input) {
  const next = validateConfig(input);
  ui.setConfig(next);
  config = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(config));
  } catch {
    ui.notify('Export JSON to keep a copy of this precinct.');
  }
  refresh();
  return getConfig();
}
const labels = {
  choon: 'Chōon-tei',
  forms: 'Circle, Triangle, Square',
  daio: 'Daiō-en',
  buildings: 'Hōjō and galleries',
  precinct: 'Dharma hall and Sanmon',
  teahouse: 'Tōyōbō tea room',
};
const tabs = {
  gardens: ['choon', 'forms', 'daio'],
  halls: ['buildings', 'precinct', ...(fields.teahouse ? ['teahouse'] : [])],
};
const editor = createParameterEditor(
  { fields, labels, tabs, original, validateConfig, filename: 'kennin-ji.json' },
  getConfig,
  setConfig,
  ui.notify
);
document.querySelector('#edit').onclick = () => editor.open();
document.querySelectorAll('[data-season]').forEach(
  (button) =>
    (button.onclick = () => {
      if (config.choon.season === button.dataset.season) return;
      const next = getConfig();
      next.choon.season = button.dataset.season;
      setConfig(next);
    })
);
window.kenninji = Object.freeze({
  getConfig,
  setConfig,
  setView: ui.setView,
  reset: () => setConfig(original),
});
refresh();
try {
  const { createViewer } = await import('./scene.js');
  await ui.mount(createViewer, { config });
} catch (error) {
  console.error('Temple viewer could not start.', error);
  ui.onLoss(error);
}
