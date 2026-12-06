import { fields, original, validateConfig } from './config.js';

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
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function createEditor(getConfig, applyConfig, notify) {
  const dialog = document.querySelector('#editor');
  const body = document.querySelector('#edit-body');
  const error = document.querySelector('#edit-error');
  const form = document.querySelector('#edit-form');
  let draft, tab, stoneIndex;
  const showError = (text = '') => {
    error.textContent = text;
    error.hidden = !text;
  };

  function fieldset(key, target) {
    body.append(element('h3', '', labels[key] || 'Stone dimensions'));
    const grid = element('div', 'inputs');
    body.append(grid);
    for (const [name, spec] of Object.entries(fields[key])) {
      const label = element('label', 'field');
      const title = element('span', 'field-title', spec.label);
      if (spec.unit) title.append(element('small', '', spec.unit));
      label.append(title);
      const input = element(spec.options ? 'select' : 'input');
      input.setAttribute('aria-label', labels[key] ? labels[key] + ' · ' + spec.label : spec.label);
      if (spec.options) {
        for (const [value, caption] of Object.entries(spec.options)) input.add(new Option(caption, value));
        input.value = target[name];
      } else if (spec.boolean) {
        input.type = 'checkbox';
        input.checked = target[name];
      } else {
        Object.assign(input, {
          type: 'number',
          required: true,
          min: spec.min,
          max: spec.max,
          step: spec.step === 1 ? 1 : 'any',
          value: target[name],
        });
      }
      input.addEventListener('input', () => {
        const previous = target[name];
        const value = spec.options ? input.value : spec.boolean ? input.checked : input.valueAsNumber;
        // Keep positions proportional when a visitor resizes the bed in the form.
        // JSON coordinates remain explicit metres.
        if (key === 'garden' && input.validity.valid && Number.isFinite(previous) && previous > 0) {
          const axis = name === 'width' ? 'x' : 'z';
          draft.stones.forEach((s) => {
            s[axis] = +((s[axis] * value) / previous).toFixed(4);
          });
        }
        if (spec.options || spec.boolean || input.validity.valid) target[name] = value;
      });
      label.append(input);
      grid.append(label);
    }
  }

  function jsonValue() {
    try {
      return validateConfig(JSON.parse(body.querySelector('textarea').value));
    } catch (e) {
      throw Error(e instanceof SyntaxError ? 'Check the JSON syntax. ' + e.message : e.message);
    }
  }

  function render() {
    body.replaceChildren();
    showError();
    document
      .querySelectorAll('[data-tab]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    if (tab === 'garden') {
      ['garden', 'sand', 'moss', 'pond', 'environment'].forEach((key) => fieldset(key, draft[key]));
    } else if (tab === 'buildings') {
      ['veranda', 'temple', 'pavilion', 'wall', 'basin', 'kuri'].forEach((key) => fieldset(key, draft[key]));
    } else if (tab === 'stones') {
      const nav = element('div', 'stone-nav');
      const select = element('select', 'stone-selector');
      select.setAttribute('aria-label', 'Select a stone');
      draft.stones.forEach((s, i) => select.add(new Option('Stone ' + (i + 1) + '  ·  Group ' + s.group, i)));
      select.value = stoneIndex;
      select.onchange = () => {
        stoneIndex = +select.value;
        render();
      };
      const add = element('button', '', 'Add');
      const remove = element('button', '', 'Remove');
      add.type = remove.type = 'button';
      add.disabled = draft.stones.length >= 48;
      remove.disabled = draft.stones.length <= 1;
      add.onclick = () => {
        const source = draft.stones[stoneIndex];
        draft.stones.push({
          ...source,
          x: Math.min(draft.garden.width / 2 - 0.2, source.x + 0.7),
          seed: (source.seed % 2147483600) + 1,
        });
        stoneIndex = draft.stones.length - 1;
        render();
      };
      remove.onclick = () => {
        draft.stones.splice(stoneIndex, 1);
        stoneIndex = Math.min(stoneIndex, draft.stones.length - 1);
        render();
      };
      nav.append(select, add, remove);
      body.append(nav);
      body.append(
        element(
          'p',
          'editor-note',
          'Coordinates start at the centre of the bed. Positive X runs west. Positive Z points north toward the veranda.'
        )
      );
      fieldset('stone', draft.stones[stoneIndex]);
    } else {
      body.append(
        element(
          'p',
          'editor-note',
          'Edit the full layout in metres and degrees, or transfer a garden between browsers.'
        )
      );
      const area = element('textarea', 'json-area');
      area.setAttribute('aria-label', 'Garden layout JSON');
      area.spellcheck = false;
      area.value = JSON.stringify(draft, null, 2);
      const actions = element('div', 'file-actions');
      const upload = element('button', '', 'Import file');
      const download = element('button', '', 'Export JSON');
      upload.type = download.type = 'button';
      const file = element('input');
      file.type = 'file';
      file.accept = '.json,application/json';
      file.hidden = true;
      upload.onclick = () => file.click();
      file.onchange = async () => {
        if (!file.files.length) return;
        try {
          if (file.files[0].size > 512000) throw Error('Choose a layout smaller than 500 KB.');
          const imported = validateConfig(JSON.parse(await file.files[0].text()));
          area.value = JSON.stringify(imported, null, 2);
          showError();
        } catch (e) {
          showError(e.message);
        }
        file.value = '';
      };
      download.onclick = () => {
        try {
          const data = JSON.stringify(jsonValue(), null, 2);
          const url = URL.createObjectURL(new Blob([data + '\n'], { type: 'application/json' }));
          const a = element('a');
          a.href = url;
          a.download = 'ryoan-ji.json';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showError();
        } catch (e) {
          showError(e.message);
        }
      };
      actions.append(upload, download, file);
      body.append(area, actions);
    }
  }

  function open(section = 'garden', index = 0) {
    draft = getConfig();
    tab = section;
    stoneIndex = Math.max(0, Math.min(index, draft.stones.length - 1));
    render();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  document.querySelectorAll('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      try {
        if (tab === 'json') {
          draft = jsonValue();
          stoneIndex = Math.min(stoneIndex, draft.stones.length - 1);
        } else if (!form.reportValidity()) return;
        tab = b.dataset.tab;
        render();
      } catch (e) {
        showError(e.message);
      }
    })
  );
  document.querySelector('#reset').onclick = () => {
    draft = structuredClone(original);
    stoneIndex = 0;
    render();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    try {
      applyConfig(tab === 'json' ? jsonValue() : draft);
      dialog.close();
    } catch (e) {
      showError(e.message);
      return;
    }
    notify('Garden updated.');
  };
  return { open };
}
