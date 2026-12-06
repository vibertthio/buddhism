import { gardenShapes } from './garden.js';
import { rakePlanImage } from './raking.js';

const tau = Math.PI * 2;

export function createPlan(canvas, pick) {
  const ctx = canvas.getContext('2d');
  let model,
    station,
    selected,
    surface,
    targets = [];
  function gardenSurface(model, width, height) {
    if (surface?.model === model && surface.width === width && surface.height === height) return surface;
    const shapes = gardenShapes(model.stones, model.moss);
    const drawing = document.createElement('canvas');
    drawing.width = width;
    drawing.height = height;
    drawing
      .getContext('2d')
      .putImageData(rakePlanImage(model.garden, model.sand, shapes, width, height), 0, 0);
    surface = { model, shapes, drawing, width, height };
    return surface;
  }
  function paint() {
    if (!model) return;
    const bounds = canvas.getBoundingClientRect();
    const W = bounds.width,
      H = bounds.height;
    if (!W || !H) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { garden, stones, pavilion, veranda } = model;
    const halfWidth = garden.width / 2,
      halfDepth = garden.depth / 2;
    const scale = Math.min(
      (W - 15) / (garden.width + pavilion.width + 1.6),
      (H - 21) / (garden.depth + veranda.depth + 1.3)
    );
    const cx = W / 2 + pavilion.width * scale * 0.5,
      cy = H / 2 - veranda.depth * scale * 0.48;
    const px = (x) => cx + x * scale,
      py = (z) => cy + z * scale;
    const rect = (x, z, w, d, fill, stroke) => {
      ctx.fillStyle = fill;
      ctx.fillRect(px(x), py(z), w * scale, d * scale);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.85;
        ctx.strokeRect(px(x), py(z), w * scale, d * scale);
      }
    };
    const line = (x, z, x2, z2, color, width = 0.7) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(px(x), py(z));
      ctx.lineTo(px(x2), py(z2));
      ctx.stroke();
    };
    rect(
      -halfWidth - 0.24,
      -halfDepth - 0.24,
      garden.width + 0.48,
      garden.depth + 0.48,
      '#c0b59a',
      '#777d6d'
    );
    rect(-halfWidth, -halfDepth, garden.width, garden.depth, '#eeeee0', '#9da18d');
    rect(
      -halfWidth - pavilion.width - 0.32,
      halfDepth + 0.18 - pavilion.depth + veranda.depth,
      pavilion.width,
      pavilion.depth,
      '#d8cbb0',
      '#97876b'
    );
    rect(-halfWidth, halfDepth + 0.25, garden.width, veranda.depth, '#e4d8bd', '#a08c6c');
    for (let x = -halfWidth + 0.32; x < halfWidth; x += 0.5)
      line(x, halfDepth + 0.27, x, halfDepth + veranda.depth + 0.23, '#b4a289', 0.5);
    for (let z = halfDepth + veranda.depth; z > halfDepth + veranda.depth - pavilion.depth + 0.2; z -= 0.56)
      line(-halfWidth - pavilion.width - 0.3, z, -halfWidth - 0.34, z, '#b4a289', 0.5);
    const surface = gardenSurface(
      model,
      Math.max(1, Math.min(960, Math.round(garden.width * scale * dpr))),
      Math.max(1, Math.min(640, Math.round(garden.depth * scale * dpr)))
    );
    ctx.drawImage(
      surface.drawing,
      px(-halfWidth),
      py(-halfDepth),
      garden.width * scale,
      garden.depth * scale
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(px(-halfWidth), py(-halfDepth), garden.width * scale, garden.depth * scale);
    ctx.clip();
    for (const { outline } of surface.shapes.mossIslands) {
      ctx.beginPath();
      outline.forEach((p, i) => (i ? ctx.lineTo(px(p.x), py(p.z)) : ctx.moveTo(px(p.x), py(p.z))));
      ctx.closePath();
      ctx.fillStyle = '#aab58a';
      ctx.fill();
      ctx.lineWidth = 0.5;
      ctx.strokeStyle = '#899874';
      ctx.stroke();
    }
    ctx.restore();
    // Keep the selected footprint visible even when an edited layout overlaps two stones.
    const drawOrder = stones.map((_, i) => i).sort((a, b) => Number(a === selected) - Number(b === selected));
    targets = drawOrder.map((i) => {
      const s = stones[i];
      ctx.save();
      ctx.translate(px(s.x), py(s.z));
      ctx.rotate((-s.rotation * Math.PI) / 180);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const angle = (k * tau) / 8,
          wobble = 0.9 + 0.1 * Math.sin(k * 5.7 + s.seed);
        const x = Math.cos(angle) * s.width * 0.52 * scale * wobble,
          z = Math.sin(angle) * s.depth * 0.53 * scale * wobble;
        if (k === 0) ctx.moveTo(x, z);
        else ctx.lineTo(x, z);
      }
      ctx.closePath();
      ctx.fillStyle = i === selected ? '#a34e33' : '#4b5145';
      if (i === selected) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#f9f3dd';
        ctx.stroke();
        ctx.lineWidth = 1.75;
        ctx.strokeStyle = '#9e4d34';
        ctx.stroke();
      }
      ctx.fill();
      ctx.restore();
      return { x: px(s.x), y: py(s.z), i };
    });
    // The drawing follows the visitor's orientation, with north at the bottom.
    const lx = px(-halfWidth),
      rx = px(halfWidth),
      ly = py(-halfDepth) - 6;
    ctx.strokeStyle = '#9da38f';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 2);
    ctx.lineTo(lx, ly + 2);
    ctx.moveTo(lx, ly);
    ctx.lineTo(rx, ly);
    ctx.moveTo(rx, ly - 2);
    ctx.lineTo(rx, ly + 2);
    ctx.stroke();
    const measure = garden.width + ' m';
    ctx.font = '8px monospace';
    const mw = ctx.measureText(measure).width;
    ctx.fillStyle = '#fcfbf6';
    ctx.fillRect((lx + rx - mw) / 2 - 3, ly - 4, mw + 6, 8);
    ctx.fillStyle = '#67705e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(measure, (lx + rx) / 2, ly);
    if (['veranda', 'hall', 'pavilion'].includes(station)) {
      const p =
        station === 'pavilion'
          ? [-halfWidth - pavilion.width / 2, halfDepth + veranda.depth - pavilion.depth * 0.71]
          : station === 'hall'
            ? [0, halfDepth + veranda.depth * 0.98]
            : [-Math.min(halfWidth * 0.9, model.temple.width / 2 - 0.3), halfDepth + veranda.depth * 0.43];
      const az = station === 'pavilion' ? Math.PI / 2 : station === 'veranda' ? 0.9 : 0;
      ctx.save();
      ctx.translate(px(p[0]), py(p[1]));
      ctx.rotate(az);
      ctx.fillStyle = '#ae593d';
      ctx.beginPath();
      ctx.moveTo(0, -4.2);
      ctx.lineTo(2.8, 2.7);
      ctx.lineTo(0, 1.6);
      ctx.lineTo(-2.8, 2.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    canvas.setAttribute(
      'aria-label',
      'Plan of the ' +
        garden.width +
        ' by ' +
        garden.depth +
        ' metre garden with ' +
        stones.length +
        ' stones. ' +
        (Number.isInteger(selected) && stones[selected] ? 'Stone ' + (selected + 1) + ' selected. ' : '') +
        'Select a stone to edit it.'
    );
  }
  canvas.addEventListener('click', (e) => {
    if (!targets.length) return;
    const box = canvas.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top;
    const nearest = targets.reduce((best, p) =>
      Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best
    );
    if (Math.hypot(nearest.x - x, nearest.y - y) < 13) pick(nearest.i);
  });
  new ResizeObserver(paint).observe(canvas);
  return (config, view, selectedStone = null) => {
    model = config;
    station = view;
    selected = selectedStone;
    paint();
  };
}
