// Seeded design studies. The measured-plan interpretation lives separately in garden-defaults.js.
export const compositionRecipes = [
  {
    id: 'sanzon',
    label: 'Sanzon triads',
    description:
      'A tall principal stone stands between two unequal attendants. Three groups carry the silhouette across the bed.',
  },
  {
    id: 'receding',
    label: 'Receding ridge',
    description:
      'Alternating rock shoulders grow smaller toward the back, like overlapping ridges seen from the veranda.',
  },
  {
    id: 'interval',
    label: 'Open gravel',
    description:
      'Three unequal clusters hold the edges. A broad, continuous opening leads in from the veranda.',
  },
  {
    id: 'cascade',
    label: 'Dry cascade',
    description:
      'Uprights flank a mirror stone. A low receiving stone and downstream banks trace the fall into raked gravel.',
  },
];

export const compositionOperations = [
  {
    id: 'companion',
    label: 'Add a companion',
    description: 'Place a smaller supporting stone at the foot of the selected stone.',
  },
  {
    id: 'echo',
    label: 'Add an edge stone',
    description: 'Extend the selected group with a low stone pointing toward a neighbouring group.',
  },
  {
    id: 'triad',
    label: 'Add a triad',
    description: 'Find open ground for a new group of three upright stones.',
  },
  {
    id: 'pair',
    label: 'Add a reclining pair',
    description: 'Set a long low stone and a smaller shoulder in an open part of the bed.',
  },
  {
    id: 'remove-stone',
    label: 'Remove selected stone',
    description: 'Lift this stone out and leave the others in place.',
  },
  {
    id: 'thin',
    label: 'Thin selected group',
    description: 'Remove its smallest secondary stone and keep the principal stone.',
  },
  {
    id: 'remove-group',
    label: 'Remove selected group',
    description: 'Lift out all stones in the selected group.',
  },
  {
    id: 'open-space',
    label: 'Open an interval',
    description: 'Remove the group with the least combined visual mass to enlarge the gravel around it.',
  },
];

const TAU = Math.PI * 2;
const radians = (angle) => (angle * Math.PI) / 180;
const rounded = (value) => Math.round(value * 1000) / 1000;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const sizeOfGarden = ({ width, depth }) => Math.min(width / 25, depth / 10, 1.65);
const take = (r, low, high) => low + (high - low) * r();
const visualMass = (s) => s.height * Math.sqrt(s.width * s.depth);

function randomSource(seed = 1) {
  let state = 2166136261;
  for (const c of String(seed)) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

// Rock geometry is normalized to its width × depth box before Three.js applies yaw.
// Separating axes keep the *rotated* full footprints apart, including corners of broad slabs.
function footprint(stone) {
  const a = radians(stone.rotation);
  return {
    x: stone.x,
    z: stone.z,
    u: [Math.cos(a), -Math.sin(a)],
    v: [Math.sin(a), Math.cos(a)],
    w: stone.width / 2,
    d: stone.depth / 2,
  };
}
const radiusOn = (box, ax, az) =>
  box.w * Math.abs(ax * box.u[0] + az * box.u[1]) + box.d * Math.abs(ax * box.v[0] + az * box.v[1]);
function separation(a, b) {
  const x = b.x - a.x,
    z = b.z - a.z;
  let best = -Infinity;
  for (const [ax, az] of [a.u, a.v, b.u, b.v]) {
    const gap = Math.abs(x * ax + z * az) - radiusOn(a, ax, az) - radiusOn(b, ax, az);
    best = Math.max(best, gap);
  }
  return best;
}
function fits(bed, box, others, gap) {
  return (
    Math.abs(box.x) + radiusOn(box, 1, 0) + gap <= bed.width / 2 &&
    Math.abs(box.z) + radiusOn(box, 0, 1) + gap <= bed.depth / 2 &&
    others.every((other) => separation(box, other) >= gap)
  );
}

// Proportions are original to these studies. Sanzon follows the vertical triad described in
// https://najga.org/japanese-garden-garden-rocks/ . Recession, base stones, sute-ishi and the
// figure/ground relationships follow van Tonder & Lyons: https://philarchive.org/archive/VANVPI .
// For the parts of a dry cascade: https://www.nabunken.go.jp/org/bunka/jgd/pages/WaterfallStoneArrangement.html .
const forms = {
  principal: [1.14, 0.84, 1.65],
  attendant: [0.78, 0.67, 0.91],
  smallUpright: [0.66, 0.51, 0.61],
  shoulder: [0.88, 0.67, 0.63],
  long: [1.42, 0.7, 0.57],
  low: [0.74, 0.51, 0.3],
  mirror: [1.03, 0.56, 1.08],
  receiver: [1.23, 0.74, 0.25],
  divider: [0.85, 0.51, 0.56],
};
// Local metres at scale 1: stone form, along-group offset, depth offset, rotation about the group axis.
const arrangements = {
  triad: [
    ['principal', 0, -0.13, -6],
    ['attendant', -1.34, 0.18, 10],
    ['smallUpright', 1.08, 0.51, -12],
  ],
  pair: [
    ['long', -0.41, -0.08, 1],
    ['shoulder', 0.99, 0.18, -13],
  ],
  fold: [
    ['long', -0.67, -0.24, -10],
    ['shoulder', 0.22, 0.76, 17],
    ['low', 1.18, -0.2, 7],
  ],
  single: [['low', 0, 0, 0]],
  cataract: [
    ['principal', -1.29, -0.27, -14],
    ['mirror', 0.12, -0.05, 3],
    ['attendant', 1.37, -0.28, 17],
    ['receiver', 0.36, 1.19, 12],
  ],
  bank: [
    ['shoulder', -0.46, -0.07, -8],
    ['low', 0.66, 0.41, 7],
  ],
  divider: [['divider', 0, 0, 0]],
};
function makeStone(r, group, form, size, rotation) {
  const [w, d, h] = forms[form];
  return {
    group,
    x: 0,
    z: 0,
    width: rounded(clamp(w * size * take(r, 0.88, 1.1), 0.1, 5)),
    depth: rounded(clamp(d * size * take(r, 0.91, 1.09), 0.1, 4)),
    height: rounded(clamp(h * size * take(r, 0.9, 1.11), 0.06, 4)),
    rotation: rounded(((rotation + 540) % 360) - 180),
    seed: 1 + Math.floor(r() * 2147483646),
    moss: form !== 'low',
  };
}
function makeGroup(r, id, arrangement, size, rotation, gap) {
  const cos = Math.cos(radians(rotation)),
    sin = Math.sin(radians(rotation));
  const group = arrangements[arrangement].map(([form, u, v, angle]) => {
    // One stone can answer a neighbour's long axis while turning a different face to the visitor.
    const stone = makeStone(r, id, form, size, rotation + angle + take(r, -7, 7));
    u = size * (u + take(r, -0.065, 0.065));
    v = size * (v + take(r, -0.065, 0.065));
    stone.x = u * cos + v * sin;
    stone.z = -u * sin + v * cos;
    return stone;
  });
  // Broad, obliquely oriented stones need a little more room than a slender stone in
  // the same role. Spread this new cluster about its own origin before judging its site.
  for (let attempt = 0; attempt < 8; attempt++) {
    const boxes = group.map(footprint);
    if (
      boxes.every((box, i) =>
        boxes.slice(0, i).every((other) => separation(box, other) >= gap / 0.7 + 0.005),
      )
    )
      break;
    for (const stone of group) {
      stone.x *= 1.095;
      stone.z *= 1.095;
    }
  }
  return group;
}
function translated(group, x, z, scale = 1) {
  return group.map((s) => ({
    ...s,
    x: rounded(x + s.x * scale),
    z: rounded(z + s.z * scale),
    width: rounded(Math.max(0.1, s.width * scale)),
    depth: rounded(Math.max(0.1, s.depth * scale)),
    height: rounded(Math.max(0.06, s.height * scale)),
  }));
}
function groupFits(bed, stones, occupied, gap, between = gap) {
  const within = [];
  for (const stone of stones) {
    const box = footprint(stone);
    if (!fits(bed, box, within, gap) || occupied.some((other) => separation(box, other) < between))
      return false;
    within.push(box);
  }
  return true;
}

function scheme(recipe, r) {
  const mirror = r() < 0.5 ? -1 : 1;
  // Coordinates mark unequal centres of visual mass as fractions of overall width and depth.
  // Receding ridges progressively narrow their intervals and apparent scale away from the veranda.
  let sites, sand, moss;
  if (recipe === 'sanzon') {
    sites = [
      ['triad', -0.285, -0.13, 1.29, -13],
      ['triad', 0.045, 0.21, 0.74, 22],
      ['triad', 0.32, -0.23, 0.87, -8],
    ];
    sand = { pattern: 'islands', spacing: 0.19, angle: 0 };
    moss = { enabled: true, style: 'islands', margin: 0.22 };
  } else if (recipe === 'receding') {
    sites = [
      ['fold', -0.35, 0.25, 1.27, -16],
      ['fold', -0.06, -0.01, 1.02, 11],
      ['pair', 0.18, -0.16, 0.82, -12],
      ['single', 0.345, -0.27, 0.7, 7],
    ];
    sand = { pattern: 'waves', spacing: 0.2, angle: mirror * 12 };
    moss = { enabled: true, style: 'patches', margin: 0.2 };
  } else if (recipe === 'interval') {
    sites = [
      ['fold', -0.32, -0.16, 1.22, -17],
      ['pair', 0.305, 0.13, 0.92, 18],
      ['single', 0.235, -0.29, 0.7, -14],
    ];
    sand = { pattern: 'parallel', spacing: 0.17, angle: mirror * 4 };
    moss = { enabled: true, style: 'feet', margin: 0.16 };
  } else {
    sites = [
      ['cataract', -0.24, -0.24, 1.13, -14],
      ['bank', -0.035, 0.075, 0.85, 28],
      ['bank', 0.19, -0.015, 0.69, 14],
      ['divider', 0.32, 0.25, 0.74, -34],
    ];
    sand = { pattern: 'stream', spacing: 0.18, angle: mirror * 19 };
    moss = { enabled: true, style: 'patches', margin: 0.19 };
  }
  return {
    sites: sites.map(([form, x, z, size, angle]) => ({
      form,
      x: mirror * x,
      z,
      size,
      angle: mirror * angle,
    })),
    sand,
    moss,
  };
}
function failure(config, stoneIndex, message) {
  return { ok: false, config, stoneIndex, message };
}
function success(config, stoneIndex, message) {
  return { ok: true, config, stoneIndex, message };
}

export function composeLayout(config, { recipe = 'sanzon', seed = 1 } = {}) {
  const study = compositionRecipes.find((v) => v.id === recipe);
  if (!study) return failure(config, 0, 'Choose a supported layout study.');
  const r = randomSource(seed),
    bed = config.garden,
    unit = sizeOfGarden(bed),
    gap = unit * 0.075;
  const { sites, sand, moss } = scheme(recipe, r),
    placed = [],
    occupied = [];
  for (let i = 0; i < sites.length; i++) {
    const site = sites[i],
      x = (site.x + take(r, -0.028, 0.028)) * bed.width,
      z = (site.z + take(r, -0.047, 0.047)) * bed.depth;
    const pieces = makeGroup(
      r,
      i + 1,
      site.form,
      site.size * unit * take(r, 0.88, 1.1),
      site.angle + take(r, -13, 13),
      gap,
    );
    let accepted;
    for (const scale of [1, 0.91, 0.81, 0.7]) {
      for (let j = 0; j < 21; j++) {
        const xx = j ? x + take(r, -0.045, 0.045) * bed.width : x,
          zz = j ? z + take(r, -0.065, 0.065) * bed.depth : z;
        const proposal = translated(pieces, xx, zz, scale);
        if (!groupFits(bed, proposal, occupied, gap, Math.max(gap, 0.35 * unit))) continue;
        accepted = proposal;
        break;
      }
      if (accepted) break;
    }
    if (!accepted) return failure(config, 0, 'This bed has too little space for the complete study.');
    occupied.push(...accepted.map(footprint));
    placed.push(...accepted);
  }
  const next = {
    ...config,
    stones: placed,
    sand: { ...config.sand, ...sand },
    moss: { ...config.moss, ...moss },
  };
  return success(next, 0, `${study.label} placed ${placed.length} stones in ${sites.length} groups.`);
}

function grouped(stones) {
  const groups = new Map();
  stones.forEach((s, i) => {
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group).push(i);
  });
  return groups;
}
function availableGroup(stones) {
  const used = new Set(stones.map((s) => s.group));
  for (let i = 1; i <= 32; i++) if (!used.has(i)) return i;
  return 0;
}
function addGroup(config, operation, r, stoneIndex) {
  const { garden: bed, stones } = config,
    count = arrangements[operation].length;
  if (stones.length + count > 48)
    return failure(
      config,
      stoneIndex,
      `A ${count}-stone group needs ${count} free places in the 48-stone limit.`,
    );
  const group = availableGroup(stones);
  if (!group) return failure(config, stoneIndex, 'All 32 group numbers are in use.');
  const unit = sizeOfGarden(bed),
    occupied = stones.map(footprint),
    gap = unit * 0.075;
  const pieces = makeGroup(r, group, operation, unit * take(r, 0.76, 1.03), take(r, -36, 36), gap);
  const mass = stones.reduce((sum, s) => sum + visualMass(s), 0);
  const cx = mass ? stones.reduce((sum, s) => sum + s.x * visualMass(s), 0) / mass : 0;
  const cz = mass ? stones.reduce((sum, s) => sum + s.z * visualMass(s), 0) / mass : 0;
  let chosen;
  for (const scale of [1, 0.85, 0.7]) {
    let best = -Infinity;
    for (let i = 0; i < 115; i++) {
      const x = take(r, -0.45, 0.45) * bed.width,
        z = take(r, -0.43, 0.43) * bed.depth;
      const candidate = translated(pieces, x, z, scale);
      if (!groupFits(bed, candidate, occupied, gap, unit * 0.37 * scale)) continue;
      const nearest = occupied.length
        ? Math.min(...occupied.map((o) => Math.hypot(x - o.x, z - o.z) - Math.max(o.w, o.d)))
        : 2 * unit;
      // Prefer breathing room around the new group and a gentle counterweight to the existing mass.
      const balance = -((cx * x) / (bed.width * bed.width) + (cz * z) / (bed.depth * bed.depth));
      const edge = Math.abs(x) / bed.width + (0.32 * Math.abs(z)) / bed.depth;
      const score = Math.min(nearest / unit, 4.5) * 0.44 + balance * 6 + edge + take(r, 0, 0.23);
      if (score > best) {
        chosen = candidate;
        best = score;
      }
    }
    if (chosen) break;
  }
  if (!chosen)
    return failure(config, stoneIndex, 'There is too little unoccupied gravel for this group.');
  return success(
    { ...config, stones: [...stones, ...chosen] },
    stones.length,
    `Placed group ${group} with ${count} stones.`,
  );
}

function addLocal(config, operation, r, index) {
  const { stones, garden: bed } = config,
    selected = stones[index],
    unit = sizeOfGarden(bed),
    gap = unit * 0.075;
  if (stones.length >= 48) return failure(config, index, 'The garden already contains 48 stones.');
  const siblings = stones.filter((s) => s.group === selected.group);
  const other = stones.filter((s) => s.group !== selected.group);
  let anchor = selected,
    heading = -radians(anchor.rotation) + (r() < 0.5 ? 0 : Math.PI);
  if (operation === 'echo') {
    const center = {
      x: siblings.reduce((a, s) => a + s.x, 0) / siblings.length,
      z: siblings.reduce((a, s) => a + s.z, 0) / siblings.length,
    };
    const nearest = other.reduce(
      (best, s) =>
        !best ||
        Math.hypot(s.x - center.x, s.z - center.z) < Math.hypot(best.x - center.x, best.z - center.z)
          ? s
          : best,
      null,
    );
    if (nearest) heading = Math.atan2(nearest.z - center.z, nearest.x - center.x);
    else if (Math.hypot(selected.x - center.x, selected.z - center.z) > 0.05)
      heading = Math.atan2(selected.z - center.z, selected.x - center.x);
    const edgeScore = (s) => (s.x - center.x) * Math.cos(heading) + (s.z - center.z) * Math.sin(heading);
    anchor = siblings.reduce((outer, s) => (edgeScore(s) > edgeScore(outer) ? s : outer), selected);
  }
  const length = clamp(
    Math.max(anchor.width, anchor.depth) * take(r, 0.55, 0.83),
    unit * 0.31,
    unit * 1.35,
  );
  const stone = makeStone(
    r,
    selected.group,
    operation === 'echo' ? 'low' : 'shoulder',
    length,
    anchor.rotation + take(r, -23, 23),
  );
  stone.height = rounded(clamp(Math.min(stone.height, anchor.height * take(r, 0.42, 0.7)), 0.06, 4));
  stone.moss = operation !== 'echo' && anchor.moss !== false;
  const anchorBox = footprint(anchor),
    box = footprint(stone),
    occupied = stones.map(footprint);
  let found;
  for (let i = 0; i < 72; i++) {
    // Start on the chosen long axis. Broaden the search around the same anchor if neighbours block it.
    const spread = i < 24 ? 0.63 : Math.PI,
      a = heading + take(r, -spread, spread),
      dx = Math.cos(a),
      dz = Math.sin(a);
    const interval = operation === 'echo' ? take(r, 0.33, 0.72) * unit : take(r, 0.04, 0.28) * unit;
    const distance = radiusOn(anchorBox, dx, dz) + radiusOn(box, dx, dz) + gap + interval;
    const candidate = {
      ...stone,
      x: rounded(anchor.x + dx * distance),
      z: rounded(anchor.z + dz * distance),
    };
    if (fits(bed, footprint(candidate), occupied, gap)) {
      found = candidate;
      break;
    }
  }
  if (!found)
    return failure(
      config,
      index,
      'No clear space beside this group. Choose another stone or thin the group.',
    );
  return success(
    { ...config, stones: [...stones, found] },
    stones.length,
    `Added ${operation === 'echo' ? 'an edge stone' : 'a companion'} to group ${selected.group}.`,
  );
}

function subtract(config, operation, index) {
  const { stones } = config,
    groups = grouped(stones),
    selected = stones[index],
    members = groups.get(selected.group);
  let omit, message;
  if (operation === 'remove-stone') {
    omit = [index];
    message = `Removed stone ${index + 1}.`;
  } else if (operation === 'thin') {
    if (members.length < 2)
      return failure(config, index, 'This group contains only its principal stone.');
    const ranked = [...members].sort((a, b) => visualMass(stones[b]) - visualMass(stones[a]) || a - b);
    omit = [ranked.at(-1)];
    message = `Removed a secondary stone from group ${selected.group}.`;
  } else {
    let id = selected.group;
    if (operation === 'open-space') {
      let min = Infinity;
      for (const [group, indices] of groups) {
        const mass = indices.reduce((sum, i) => sum + visualMass(stones[i]), 0);
        if (mass < min) {
          min = mass;
          id = group;
        }
      }
    }
    omit = groups.get(id);
    message = `Removed group ${id} and its ${omit.length} ${omit.length === 1 ? 'stone' : 'stones'}.`;
  }
  if (omit.length === stones.length)
    return failure(config, index, 'Keep at least one stone in the garden.');
  const deleted = new Set(omit),
    remaining = stones.filter((s, i) => !deleted.has(i));
  const kept = remaining.indexOf(selected),
    nearest = Math.min(remaining.length - 1, index - omit.filter((i) => i < index).length);
  return success({ ...config, stones: remaining }, kept < 0 ? nearest : kept, message);
}

export function editComposition(config, { operation, seed = 1, stoneIndex = 0 } = {}) {
  if (!compositionOperations.some((o) => o.id === operation))
    return failure(config, stoneIndex, 'Choose a supported stone edit.');
  const r = randomSource(seed);
  if (operation === 'triad' || operation === 'pair') return addGroup(config, operation, r, stoneIndex);
  if (!Number.isInteger(stoneIndex) || !config.stones[stoneIndex])
    return failure(config, stoneIndex, 'Choose a stone first.');
  if (operation === 'companion' || operation === 'echo')
    return addLocal(config, operation, r, stoneIndex);
  return subtract(config, operation, stoneIndex);
}
