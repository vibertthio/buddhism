import { original, validateConfig } from './config.js';
import { createEditor } from './editor.js';
import { createPlan } from './plan.js';
import { createStudio } from './studio.js';
import { setupViewerUI } from '../garden-atlas/viewer-ui.js';
const names = {
  veranda: ['Viewing veranda', '縁側'],
  hall: ['Abbot’s hall', '方丈'],
  pavilion: ['Wooden pavilion', '東廊'],
  kuri: ['Kuri entrance', '庫裏'],
  basin: ['Water basin', '蹲踞'],
  pond: ['Kyōyōchi Pond', '鏡容池'],
  plan: ['Garden overview', '俯瞰'],
};
const storageKey = 'kyoto-garden-atlas.ryoanji.v1';
let config = validateConfig(original);
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) config = validateConfig(JSON.parse(saved));
} catch {
  /* Fall back to the reference layout. */
}
const getConfig = () => structuredClone(config);
const plan = createPlan(document.querySelector('#map'), (i) => studio.pick(i));
const ui = setupViewerUI({
  views: names,
  first: 'veranda',
  onView: (name) => plan(config, name, studio.selected()),
});
function setConfig(input) {
  const next = validateConfig(input);
  ui.setConfig(next);
  config = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    ui.notify('Storage unavailable. Export JSON to keep this garden.');
  }
  return getConfig();
}
const studio = createStudio({
  getConfig,
  setConfig,
  refreshPlan: (i) => plan(config, ui.current, i),
  openPrecision: (section, id) => editor.open(section, id),
});
const editor = createEditor(getConfig, studio.commit, ui.notify);
window.ryoanji = Object.freeze({
  getConfig,
  setConfig: studio.commit,
  reset: () => studio.commit(original),
  setView: ui.setView,
  generate: (recipe, seed = 1) => studio.generate(recipe, seed),
  edit: (operation, stoneIndex, seed = 1) => studio.edit(operation, seed, stoneIndex),
});
studio.refresh();
try {
  const { createViewer } = await import('./scene.js');
  await ui.mount(createViewer, {
    config,
    onStone: (i) => {
      studio.pick(i);
    },
  });
} catch (e) {
  console.error('Garden viewer could not start.', e);
  ui.onLoss(e);
}
