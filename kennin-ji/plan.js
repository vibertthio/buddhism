import { siteLayout } from './layout.js';
import { places } from './stations.js';

export function createPlan(canvas, visit) {
  const ctx = canvas.getContext('2d');
  let config,
    current,
    targets = [];
  function paint() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!config || !w || !h) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const layout = siteLayout(config);
    const buildings = [
      'choon',
      'forms',
      'daio',
      'toyo',
      'hojo',
      'hatto',
      'sanmon',
      'northShoin',
      'shoin',
    ].filter((key) => layout[key]);
    const minX = Math.min(...buildings.map((k) => layout[k].x - layout[k].width / 2));
    const maxX = Math.max(...buildings.map((k) => layout[k].x + layout[k].width / 2));
    const minZ = Math.min(...buildings.map((k) => layout[k].z - layout[k].depth / 2));
    const maxZ = layout.sanmon.z + layout.sanmon.depth / 2;
    const s = Math.min((w * 0.6 - 18) / (maxX - minX), (h - 20) / (maxZ - minZ));
    const x = (a) => 12 + (a - minX) * s,
      y = (a) => (h - (maxZ - minZ) * s) / 2 + (a - minZ) * s;
    const garden = new Set(['choon', 'forms', 'daio', 'toyo']);
    const labelSizes = {
      choon: 'Chōon-tei',
      forms: '○ △ □',
      daio: 'Daiō-en',
      toyo: 'Tōyōbō',
      hojo: 'Hōjō',
      hatto: 'Hattō',
      sanmon: 'Sanmon',
    };
    function line(points, color, width = 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    const center = layout.axis,
      axis = x(center);
    line(
      [
        [axis, y(layout.hojo.z)],
        [axis, y(maxZ + 3)],
      ],
      '#dbd3bc',
      3 * s
    );
    for (const key of buildings) {
      const r = layout[key],
        left = x(r.x - r.width / 2),
        top = y(r.z - r.depth / 2);
      ctx.fillStyle = garden.has(key) ? '#dae1c8' : '#d7cbb6';
      ctx.strokeStyle = key === current ? '#8e4d37' : garden.has(key) ? '#a7b393' : '#a9987c';
      ctx.lineWidth = key === current ? 1.8 : 0.8;
      ctx.fillRect(left, top, r.width * s, r.depth * s);
      ctx.strokeRect(left, top, r.width * s, r.depth * s);
      if (!garden.has(key))
        line(
          [
            [left + 2, top + (r.depth * s) / 2],
            [left + r.width * s - 2, top + (r.depth * s) / 2],
          ],
          '#bbae94',
          0.7
        );
    }
    // Keep every callout legible even where adjacent courts share a wall.
    const names = buildings.filter((key) => labelSizes[key]).sort((a, b) => layout[a].z - layout[b].z);
    const top = 9,
      bottom = h - 8,
      space = Math.min(22, (bottom - top) / (names.length - 1));
    const labels = names.map((key) => y(layout[key].z));
    for (let i = 1; i < labels.length; i++) labels[i] = Math.max(labels[i], labels[i - 1] + space);
    labels[labels.length - 1] = Math.min(bottom, labels.at(-1));
    for (let i = labels.length - 2; i >= 0; i--) labels[i] = Math.min(labels[i], labels[i + 1] - space);
    targets = [];
    const lx = Math.max(x(maxX) + 19, w * 0.61);
    for (const [i, key] of names.entries()) {
      const { x: wx, z } = layout[key],
        cx = x(wx),
        cy = y(z),
        ly = labels[i],
        active = key === current;
      line(
        [
          [cx + 3, cy],
          [Math.max(cx + 6, lx - 17), cy],
          [lx - 7, ly],
        ],
        active ? '#a6573d' : '#bbc0ae',
        active ? 1 : 0.65
      );
      ctx.fillStyle = active ? '#a6573d' : '#5e7156';
      ctx.beginPath();
      ctx.arc(cx, cy, active ? 3.2 : 2, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = active ? '#894329' : '#4e594c';
      ctx.textBaseline = 'middle';
      ctx.font = (active ? 'bold ' : '') + '11px system-ui';
      ctx.fillText(labelSizes[key], lx, ly);
      targets.push({ key, cx, cy, lx, ly });
    }
    ctx.fillStyle = '#64705d';
    ctx.font = '9px monospace';
    ctx.fillText('N', 7, h - 20);
    line(
      [
        [10, h - 14],
        [10, h - 5],
      ],
      '#64705d'
    );
    line(
      [
        [8, h - 11],
        [10, h - 14],
        [12, h - 11],
      ],
      '#64705d'
    );
    canvas.setAttribute(
      'aria-label',
      'Plan of Kennin-ji. Current viewpoint: ' +
        places[current][0] +
        '. The viewpoint buttons below also navigate the plan.'
    );
  }
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect(),
      px = e.clientX - r.left,
      py = e.clientY - r.top;
    const label = targets.find((t) => px > t.lx - 5 && Math.abs(py - t.ly) < 9);
    const dot = targets.find((t) => Math.hypot(px - t.cx, py - t.cy) < 7);
    if (label || dot) visit((label || dot).key);
  };
  new ResizeObserver(paint).observe(canvas);
  return (c, station) => {
    config = c;
    current = station;
    paint();
  };
}
