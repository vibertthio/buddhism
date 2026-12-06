import { islandsFor } from './garden.js';

const tau = Math.PI * 2;

export function drawBrand(canvas) {
  const ctx = canvas.getContext('2d');
  const s = canvas.width;
  ctx.fillStyle = '#344936';
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 2, 0, tau);
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = '#e9eadc';
  ctx.lineWidth = 2.5;
  for (let r = 7; r < 100; r += 9) {
    ctx.beginPath();
    ctx.ellipse(22, 54, r, 0.68 * r, -0.52, 0, tau);
    ctx.stroke();
  }
}

export function createPlan(canvas, pick) {
  const ctx = canvas.getContext('2d');
  let model,
    station,
    targets = [];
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
    const { garden, stones, pavilion, veranda, sand, moss } = model;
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
    rect(-halfWidth - 0.24, -halfDepth - 0.24, garden.width + 0.48, garden.depth + 0.48, '#c0b59a', '#777d6d');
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
    ctx.save();
    ctx.beginPath();
    ctx.rect(px(-halfWidth), py(-halfDepth), garden.width * scale, garden.depth * scale);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate((-sand.angle * Math.PI) / 180);
    ctx.strokeStyle = '#c5c8b3';
    ctx.lineWidth = 0.5;
    const span = scale * (garden.width + garden.depth);
    for (let z = -span; z < span; z += Math.max(2.6, sand.spacing * scale * 2.1)) {
      ctx.beginPath();
      ctx.moveTo(-span, z);
      if (sand.pattern === 'waves') {
        for (let x = -span; x <= span; x += 4) ctx.lineTo(x, z + Math.sin(x * 0.05) * 3.6);
      } else ctx.lineTo(span, z);
      ctx.stroke();
    }
    ctx.restore();
    const islands = islandsFor(stones, moss.enabled ? moss.margin : 0.04);
    for (const { outline } of islands) {
      const shore = new Path2D();
      outline.forEach((p, i) => (i ? shore.lineTo(px(p.x), py(p.z)) : shore.moveTo(px(p.x), py(p.z))));
      shore.closePath();
      ctx.lineJoin = 'round';
      if (sand.pattern === 'islands') {
        for (let j = 2; j >= 1; j--) {
          ctx.lineWidth = j * 3.5;
          ctx.strokeStyle = '#afb59d';
          ctx.stroke(shore);
          ctx.lineWidth = j * 3.5 - 1.2;
          ctx.strokeStyle = '#eeeee0';
          ctx.stroke(shore);
        }
      }
      if (moss.enabled) {
        ctx.fillStyle = '#a9b288';
        ctx.fill(shore);
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = '#939e75';
        ctx.stroke(shore);
      }
    }
    targets = stones.map((s, i) => {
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
      ctx.fillStyle = '#4b5145';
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
        ' stones. Select a stone to edit it.'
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
  return (config, view) => {
    model = config;
    station = view;
    paint();
  };
}
