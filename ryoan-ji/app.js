import { original, fields, validateConfig } from './config.js';
import { createEditor } from './editor.js';
import { createPlan, drawBrand } from './plan.js';

const $ = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const names = {
  veranda: ['Viewing veranda', '縁側'],
  hall: ['Abbot’s hall', '方丈'],
  pavilion: ['Wooden pavilion', '東廊'],
  kuri: ['Kuri entrance', '庫裏'],
  basin: ['Water basin', '蹲踞'],
  pond: ['Kyōyōchi Pond', '鏡容池'],
  plan: ['Garden overview', '俯瞰'],
};
const icons = {
  external: 'M6 18 18 6M7 6h11v11',
  book: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
  headset: 'M4 7q8-2 16 0l2 9q0 2-2 2h-3l-3-3h-4l-3 3H4q-2 0-2-2zM6.5 11.5h2.2M15.3 11.5h2.2',
  layers: 'm3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  sliders: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h2m4 0h12M8 3.5h4v5H8zM14 9.5h4v5h-4zM5 15.5h4v5H5z',
  expand: 'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
  collapse: 'M10 4v6H4M14 4v6h6M20 14h-6v6M4 14h6v6',
  mouse: 'M12 2c-4.2 0-7 3.1-7 7v5c0 4.5 3.1 8 7 8s7-3.5 7-8V9c0-3.9-2.8-7-7-7zM12 5v5',
  close: 'm6 6 12 12M18 6 6 18',
  check: 'm4 12 5 5 11-11',
};
function icon(el, name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  for (const [key, value] of Object.entries({
    d: icons[name],
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.6,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  }))
    path.setAttribute(key, value);
  svg.append(path);
  el.replaceChildren(svg);
}
all('[data-icon]').forEach((el) => icon(el, el.dataset.icon));
drawBrand($('#brand-mark'));
let toastTimer;
function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 5500);
}

const storageKey = 'kyoto-garden-atlas.ryoanji.v1';
let config = structuredClone(original),
  currentView = 'veranda',
  viewer;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) config = validateConfig(JSON.parse(saved));
} catch {
  /* Start from the published model when browser storage is unavailable. */
}
const getConfig = () => structuredClone(config);
const plan = createPlan($('#map'), (i) => editor.open('stones', i));
function refresh() {
  const groups = new Set(config.stones.map((s) => s.group));
  $('#size').textContent = config.garden.width + ' × ' + config.garden.depth + ' m';
  $('#count').textContent =
    config.stones.length +
    ' ' +
    (config.stones.length === 1 ? 'stone' : 'stones') +
    ' · ' +
    groups.size +
    ' ' +
    (groups.size === 1 ? 'group' : 'groups');
  $('#rake').textContent = fields.sand.pattern.options[config.sand.pattern];
  plan(config, currentView);
}
function setConfig(input) {
  const next = validateConfig(input);
  viewer?.setConfig(next);
  config = next;
  refresh();
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    notify('Storage is unavailable. Export JSON to keep this garden.');
  }
  return getConfig();
}
const editor = createEditor(getConfig, setConfig, notify);
function describeView(name) {
  currentView = name;
  $('#view-name').textContent = names[name][0];
  $('#view-jp').textContent = names[name][1];
  all('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
  plan(config, name);
}
function setView(name, animate = true) {
  if (!Object.hasOwn(names, name))
    throw Error('Choose a published viewpoint from ' + Object.keys(names).join(', ') + '.');
  if (viewer) viewer.setView(name, animate);
  else {
    describeView(name);
    $('#viewport').style.backgroundImage = 'url("./views/' + name + '.webp")';
  }
}
window.ryoanji = Object.freeze({ getConfig, setConfig, reset: () => setConfig(original), setView });
$('#edit').onclick = () => editor.open();
all('[data-view]').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
all('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
all('dialog').forEach((dialog) =>
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  })
);
all('[data-notes]').forEach((b) => (b.onclick = () => $('#notes').showModal()));
$('#help').onclick = () => $('#instructions').showModal();
$('#retry').onclick = () => location.reload();
const stage = $('#viewport');
function expandedState() {
  const expanded = document.fullscreenElement === stage || stage.classList.contains('is-expanded');
  const btn = $('#fullscreen'),
    label = expanded ? 'Exit expanded view' : 'Expand view';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  icon(btn.firstElementChild, expanded ? 'collapse' : 'expand');
}
$('#fullscreen').onclick = async () => {
  if (document.fullscreenElement === stage) await document.exitFullscreen();
  else if (stage.classList.contains('is-expanded')) stage.classList.remove('is-expanded');
  else if (stage.requestFullscreen) {
    try {
      await stage.requestFullscreen();
    } catch {
      stage.classList.add('is-expanded');
    }
  } else stage.classList.add('is-expanded');
  expandedState();
};
document.addEventListener('fullscreenchange', expandedState);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    stage.classList.remove('is-expanded');
    expandedState();
  }
});
function onLoss() {
  viewer = undefined;
  support = false;
  $('#viewport').style.backgroundImage = 'url("./views/' + currentView + '.webp")';
  $('#scene-error').hidden = false;
  $('#render-status').textContent = 'Preview';
  $('#scene').style.visibility = 'hidden';
}
let support = false;
const vr = $('#enter-vr');
vr.onclick = async () => {
  if (viewer && (support || (await viewer.getVRSupport()))) await viewer.enterVR();
  else {
    $('#instructions').showModal();
    $('#instructions .control-list > div:last-child').scrollIntoView({ block: 'nearest' });
  }
};
refresh();
try {
  const { createViewer } = await import('./scene.js');
  viewer = createViewer({
    canvas: $('#scene'),
    config,
    onViewChange: describeView,
    onStatus: notify,
    onStone: (i) => editor.open('stones', i),
    onLoss,
    onReady: () => {
      $('#render-status').textContent = 'Live 3D';
    },
    onXRChange: (active) => {
      vr.lastChild.textContent = active ? ' Exit VR' : ' Enter VR';
      document.body.classList.toggle('in-vr', active);
    },
  });
  if (currentView !== 'veranda') viewer.setView(currentView, false);
  support = await viewer.getVRSupport();
  vr.title = support ? 'Enter the garden in your headset' : 'Headset requirements and navigation';
} catch (e) {
  console.error('Garden viewer could not start.', e);
  onLoss();
}
