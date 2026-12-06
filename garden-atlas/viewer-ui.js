const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];
const icons = {
  shuffle:
    'M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3.4-1.8 4.7-4M13 8.6C14.5 6.8 16 6 18 6h3m-4-4 4 4-4 4',
  undo: 'M4 5v6h6M4 11l3-3c5-5 13-2 13 5a7 7 0 0 1-7 7',
  redo: 'M20 5v6h-6m6 0-3-3c-5-5-13-2-13 5a7 7 0 0 0 7 7',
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
function drawBrand(canvas) {
  const ctx = canvas.getContext('2d');
  const s = canvas.width;
  ctx.fillStyle = '#344936';
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = '#e9eadc';
  ctx.lineWidth = 2.5;
  for (let r = 7; r < 100; r += 9) {
    ctx.beginPath();
    ctx.ellipse(22, 54, r, 0.68 * r, -0.52, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function setupViewerUI({ views, first, onView = () => {}, onAvailability = () => {} }) {
  let viewer,
    current = first,
    support = false,
    timer;
  const stage = $('#viewport'),
    vr = $('#enter-vr');
  function notify(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      toast.hidden = true;
    }, 4500);
  }
  function describe(name) {
    current = name;
    $('#view-name').textContent = views[name][0];
    $('#view-jp').textContent = views[name][1];
    all('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
    onView(name);
  }
  function setView(name, animate = true) {
    if (!Object.hasOwn(views, name)) throw Error('Unknown viewpoint.');
    if (viewer) viewer.setView(name, animate);
    else {
      describe(name);
      stage.style.backgroundImage = 'url("./views/' + name + '.webp")';
    }
  }
  all('[data-icon]').forEach((el) => icon(el, el.dataset.icon));
  drawBrand($('#brand-mark'));
  all('[data-view]').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  all('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
  all('dialog').forEach((d) =>
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    })
  );
  all('[data-notes]').forEach((b) => (b.onclick = () => $('#notes').showModal()));
  $('#help').onclick = () => $('#instructions').showModal();
  $('#retry').onclick = () => location.reload();
  function expanded() {
    const active = document.fullscreenElement === stage || stage.classList.contains('is-expanded');
    const b = $('#fullscreen'),
      label = active ? 'Exit expanded view' : 'Expand view';
    b.setAttribute('aria-label', label);
    b.title = label;
    icon(b.firstElementChild, active ? 'collapse' : 'expand');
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
    expanded();
  };
  document.addEventListener('fullscreenchange', expanded);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      stage.classList.remove('is-expanded');
      expanded();
    }
  });
  function onLoss(cause) {
    onAvailability(false);
    viewer = undefined;
    support = false;
    setView(current);
    const errorPanel = $('#scene-error');
    if (cause?.name === 'WebGLContextCreationError') {
      errorPanel.querySelector('p').textContent =
        'This tab could not start WebGL 2. You can explore the viewpoint previews or retry live 3D.';
    } else if (cause?.type === 'webglcontextlost') {
      errorPanel.querySelector('p').textContent =
        'The browser interrupted the 3D graphics session. Reload to restart it.';
    }
    errorPanel.hidden = false;
    $('#render-status').textContent = 'Preview';
    $('#scene').style.visibility = 'hidden';
  }
  vr.onclick = async () => {
    if (viewer && (support || (await viewer.getVRSupport()))) await viewer.enterVR();
    else {
      $('#instructions').showModal();
      $('#instructions .control-list > div:last-child').scrollIntoView({ block: 'nearest' });
    }
  };
  async function mount(create, options) {
    const initialView = current;
    viewer = create({
      ...options,
      canvas: $('#scene'),
      onViewChange: describe,
      onLoss,
      onStatus: notify,
      onReady: () => {
        $('#render-status').textContent = 'Live 3D';
        onAvailability(true);
      },
      onXRChange: (active) => {
        vr.lastChild.textContent = active ? ' Exit VR' : ' Enter VR';
        document.body.classList.toggle('in-vr', active);
      },
    });
    if (initialView !== first) viewer.setView(initialView, false);
    support = await viewer.getVRSupport();
    vr.title = support ? 'Enter the garden in your headset' : 'Headset requirements and navigation';
  }
  return {
    mount,
    setView,
    setConfig: (config) => viewer?.setConfig(config),
    notify,
    onLoss,
    get current() {
      return current;
    },
  };
}
