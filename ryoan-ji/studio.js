import { compositionRecipes, compositionOperations, composeLayout, editComposition } from './composition.js';
import { fields, original } from './config.js';

const $ = (s) => document.querySelector(s);
const descriptions = {
  ryoanji:
    'Fine ripples follow each island. A deeper outer furrow closes the collar before straight lines resume.',
  islands: 'Concentric grooves wrap the stone groups and meet a lengthwise field of gravel.',
  parallel: 'Continuous straight ridges emphasize the width and open intervals of the bed.',
  waves: 'Broad, repeating waves carry an unbroken rhythm across the gravel.',
  stream: 'A current bends around the stones, then gathers into lines downstream.',
  crosswise: 'Alternating patches turn the rake through a right angle.',
};
const nextSeed = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646);
const options = (select, items) =>
  items.forEach(({ id, label, description }) => {
    const option = new Option(label, id);
    if (description) option.title = description;
    select.add(option);
  });

export function createStudio({ getConfig, setConfig, refreshPlan, openPrecision }) {
  const feedback = $('#studio-feedback'),
    prior = [],
    later = [];
  let tab = 'layout',
    selected = 2;
  const recipe = $('#recipe'),
    work = $('#working-stone'),
    sand = $('#rake-choice'),
    moss = $('#moss-choice');
  options(recipe, compositionRecipes);
  const groups = new Set(['triad', 'pair', 'remove-group', 'open-space']);
  options(
    $('#stone-operation'),
    compositionOperations.filter((o) => !groups.has(o.id))
  );
  options(
    $('#group-operation'),
    compositionOperations.filter((o) => groups.has(o.id))
  );
  for (const [id, label] of Object.entries(fields.sand.pattern.options)) sand.add(new Option(label, id));
  for (const [id, label] of Object.entries(fields.moss.style.options)) moss.add(new Option(label, id));
  function message(text, error = false) {
    feedback.textContent = text;
    feedback.classList.toggle('error-msg', error);
  }
  function refresh() {
    const c = getConfig(),
      members = new Map();
    c.stones.forEach((s, i) => {
      if (!members.has(s.group)) members.set(s.group, []);
      members.get(s.group).push(i);
    });
    selected = Math.min(Math.max(0, selected), c.stones.length - 1);
    work.replaceChildren();
    for (const [id, indexes] of members) {
      const group = document.createElement('optgroup');
      group.label = 'Group ' + id;
      indexes.forEach((i) => group.append(new Option('Group ' + id + ' · Stone ' + (i + 1), i)));
      work.append(group);
    }
    work.value = selected;
    $('#size').textContent = c.garden.width + ' × ' + c.garden.depth + ' m';
    $('#count').textContent =
      c.stones.length +
      ' ' +
      (c.stones.length === 1 ? 'stone' : 'stones') +
      ' · ' +
      members.size +
      ' ' +
      (members.size === 1 ? 'group' : 'groups');
    sand.value = c.sand.pattern;
    moss.value = c.moss.enabled ? c.moss.style : 'bare';
    $('#surface-note').textContent = descriptions[c.sand.pattern];
    $('#collar-control').hidden = !['islands', 'ryoanji'].includes(c.sand.pattern);
    for (const [key, input, output] of rakeControls) {
      input.value = c.sand[key];
      output.value = Math.round(c.sand[key] * 100) + ' cm';
    }
    $('#undo').disabled = !prior.length;
    $('#redo').disabled = !later.length;
    refreshPlan(tab === 'stones' ? selected : null);
  }
  function commit(config, index = selected) {
    const before = getConfig();
    const result = setConfig(config);
    if (JSON.stringify(before) !== JSON.stringify(result)) {
      prior.push({ config: before, index: selected });
      if (prior.length > 40) prior.shift();
      later.length = 0;
    }
    selected = index;
    refresh();
    return result;
  }
  function replay(from, to, label) {
    const entry = from.at(-1);
    if (!entry) return;
    const prev = { config: getConfig(), index: selected };
    setConfig(entry.config);
    from.pop();
    to.push(prev);
    selected = entry.index;
    refresh();
    message(label);
  }
  $('#undo').onclick = () => replay(prior, later, 'Last edit undone.');
  $('#redo').onclick = () => replay(later, prior, 'Edit restored.');
  function chooseTab(id) {
    tab = id;
    message('');
    document
      .querySelectorAll('[data-studio-tab]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.studioTab === id)));
    $('#layout-tools').hidden = id !== 'layout';
    $('#stone-tools').hidden = id !== 'stones';
    $('#surface-tools').hidden = id !== 'surface';
    refresh();
  }
  document
    .querySelectorAll('[data-studio-tab]')
    .forEach((b) => (b.onclick = () => chooseTab(b.dataset.studioTab)));
  recipe.onchange = () => {
    $('#recipe-description').textContent = compositionRecipes.find((r) => r.id === recipe.value).description;
  };
  recipe.onchange();
  work.onchange = () => {
    selected = Number(work.value);
    refresh();
    message('');
  };
  function finish(result) {
    if (result.ok) commit(result.config, result.stoneIndex);
    message(result.message, !result.ok);
    return result;
  }
  function generate(id, seed) {
    const result = finish(composeLayout(getConfig(), { recipe: id, seed }));
    if (result.ok) {
      recipe.value = id;
      recipe.onchange();
      $('#seed').value = seed;
      $('#last-seed').textContent = '· ' + seed;
    }
    return result;
  }
  function edit(operation, seed = nextSeed(), index = selected) {
    return finish(editComposition(getConfig(), { operation, seed, stoneIndex: index }));
  }
  $('#generate').onclick = () => generate(recipe.value, nextSeed());
  $('#seed-form').onsubmit = (e) => {
    e.preventDefault();
    generate(recipe.value, Number($('#seed').value));
  };
  document
    .querySelectorAll('[data-do]')
    .forEach((b) => (b.onclick = () => edit(document.getElementById(b.dataset.do).value)));
  function surface() {
    const c = getConfig();
    c.sand.pattern = sand.value;
    c.moss.style = moss.value;
    c.moss.enabled = moss.value !== 'bare';
    commit(c);
    message('Surface updated.');
  }
  sand.onchange = moss.onchange = surface;
  const rakeControls = [
    ['spacing', $('#rake-spacing'), $('#spacing-output')],
    ['islandWidth', $('#collar-width'), $('#collar-output')],
  ];
  for (const [key, input, output] of rakeControls) {
    input.oninput = () => {
      output.value = Math.round(input.valueAsNumber * 100) + ' cm';
    };
    input.onchange = () => {
      const c = getConfig();
      c.sand[key] = input.valueAsNumber;
      commit(c);
      message('Rake updated.');
    };
  }
  $('#reference').onclick = () => {
    const c = getConfig();
    for (const k of ['garden', 'moss', 'sand', 'stones']) c[k] = structuredClone(original[k]);
    commit(c, 2);
    message('Ryōan-ji reference layout restored.');
  };
  $('#edit').onclick = () => openPrecision(tab === 'stones' ? 'stones' : 'garden', selected);
  return {
    refresh,
    commit,
    generate,
    edit,
    pick(index) {
      selected = index;
      chooseTab('stones');
    },
    selected: () => (tab === 'stones' ? selected : null),
  };
}
