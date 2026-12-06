import test from 'node:test';
import assert from 'node:assert/strict';
import { original } from '../ryoan-ji/config.js';
import { composeLayout, compositionRecipes, editComposition } from '../ryoan-ji/composition.js';

// Project actual turned corners in metres, independently of the placement algorithm.
function corners(s) {
  const a = (s.rotation * Math.PI) / 180,
    c = Math.cos(a),
    n = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, z]) => [
    s.x + (c * x * s.width) / 2 + (n * z * s.depth) / 2,
    s.z - (n * x * s.width) / 2 + (c * z * s.depth) / 2,
  ]);
}
function interveningSpace(a, b) {
  let distance = -Infinity;
  for (const polygon of [a, b]) {
    for (const i of [0, 1]) {
      const p = polygon[i],
        q = polygon[i + 1],
        length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const u = -(q[1] - p[1]) / length,
        v = (q[0] - p[0]) / length;
      const range = (points) => points.map(([x, z]) => u * x + v * z);
      const projA = range(a),
        projB = range(b);
      distance = Math.max(
        distance,
        Math.min(...projA) - Math.max(...projB),
        Math.min(...projB) - Math.max(...projA),
      );
    }
  }
  return distance;
}
function checkClear(revision, start = 0) {
  const { garden, stones } = revision;
  const polygons = stones.map(corners);
  const clearance = 0.074 * Math.min(garden.width / 25, garden.depth / 10, 1.65);
  for (let i = start; i < stones.length; i++) {
    const stone = stones[i];
    assert.ok(Number.isInteger(stone.seed) && stone.seed > 0);
    for (const [x, z] of polygons[i]) {
      assert.ok(Math.abs(x) + clearance <= garden.width / 2, `X clearance at stone ${i}`);
      assert.ok(Math.abs(z) + clearance <= garden.depth / 2, `Z clearance at stone ${i}`);
    }
    for (let j = 0; j < i; j++)
      assert.ok(
        interveningSpace(polygons[i], polygons[j]) >= clearance,
        `Clearance at stones ${i} and ${j}`,
      );
  }
}

test('all complete studies reproduce the seed and respect rotated footprints across bed sizes', () => {
  for (const { id: recipe } of compositionRecipes) {
    for (const [width, depth] of [
      [12, 5],
      [12, 25],
      [48, 5],
      [48, 25],
      [25, 10],
    ]) {
      const config = { ...original, garden: { width, depth } };
      for (const seed of [3, 8, 12, 32, 91, 7281]) {
        const result = composeLayout(config, { recipe, seed });
        assert.ok(result.ok, result.message);
        assert.deepEqual(composeLayout(config, { recipe, seed }), result);
        assert.notDeepEqual(
          composeLayout(config, { recipe, seed: seed + 1 }).config.stones,
          result.config.stones,
        );
        assert.equal(result.config.temple, config.temple);
        assert.equal(result.config.garden, config.garden);
        checkClear(result.config);
      }
    }
  }
});

test('the studies have distinct spatial and surface structures', () => {
  const compose = (recipe) => composeLayout(original, { recipe, seed: 44 }).config;
  const triads = compose('sanzon');
  for (const group of new Set(triads.stones.map((s) => s.group))) {
    const [principal, left, right] = triads.stones.filter((s) => s.group === group);
    assert.ok(left.x < principal.x && right.x > principal.x);
    assert.ok(principal.height > left.height && left.height > right.height);
  }
  const ridge = compose('receding');
  const ends = [1, 4].map((g) => ridge.stones.filter((s) => s.group === g));
  assert.ok(ends[0][0].z > ends[1][0].z);
  assert.ok(ends[0][0].width > ends[1][0].width);
  const interval = compose('interval');
  assert.ok(
    interval.stones.every((s) => corners(s).every(([x]) => Math.abs(x) > original.garden.width * 0.13)),
  );
  assert.equal(interval.sand.pattern, 'parallel');
  assert.equal(interval.moss.style, 'feet');
  const cascade = compose('cascade');
  assert.equal(cascade.stones.filter((s) => s.group === 1).length, 4);
  assert.equal(cascade.sand.pattern, 'stream');
  assert.ok(cascade.stones[0].height > cascade.stones[3].height * 3);
  assert.ok(cascade.stones.at(-1).z > cascade.stones[0].z);
});

test('additions to an edited, rotated layout keep every prior stone and process the selected group locally', () => {
  const draft = structuredClone(original);
  draft.stones[2] = { ...draft.stones[2], rotation: 121, group: 26 };
  const before = structuredClone(draft);
  for (const op of ['companion', 'echo', 'triad', 'pair']) {
    const result = editComposition(draft, { operation: op, stoneIndex: 2, seed: 473 });
    assert.ok(result.ok, result.message);
    assert.deepEqual(editComposition(draft, { operation: op, stoneIndex: 2, seed: 473 }), result);
    assert.equal(result.config.sand, draft.sand);
    assert.equal(result.config.moss, draft.moss);
    draft.stones.forEach((s, i) => assert.equal(result.config.stones[i], s));
    assert.equal(result.stoneIndex, draft.stones.length);
    const added = result.config.stones.slice(draft.stones.length);
    if (op === 'echo' || op === 'companion') {
      assert.equal(added.length, 1);
      assert.equal(added[0].group, 26);
      assert.ok(Math.hypot(added[0].x - draft.stones[2].x, added[0].z - draft.stones[2].z) < 3);
      assert.ok(added[0].height < draft.stones[2].height);
    } else {
      assert.equal(added.length, op === 'triad' ? 3 : 2);
      assert.equal(new Set(added.map((s) => s.group)).size, 1);
      assert.ok(draft.stones.every((s) => s.group !== added[0].group));
    }
    checkClear(result.config, draft.stones.length);
    assert.deepEqual(draft, before);
  }
});

test('removals preserve order, group numbers, and selection of surviving stones', () => {
  for (const op of ['remove-stone', 'thin', 'remove-group', 'open-space']) {
    const result = editComposition(original, { operation: op, stoneIndex: 2 });
    assert.ok(result.ok, result.message);
    const kept = result.config.stones;
    assert.deepEqual(
      kept,
      original.stones.filter((s) => kept.includes(s)),
    );
    assert.ok(kept[result.stoneIndex]);
    if (op === 'remove-stone')
      assert.deepEqual(
        kept,
        original.stones.filter((s, i) => i !== 2),
      );
    if (op === 'thin') {
      assert.equal(kept[result.stoneIndex], original.stones[2]);
      const group = original.stones.filter((s) => s.group === original.stones[2].group);
      const smallest = group.reduce((a, b) =>
        a.height * Math.sqrt(a.width * a.depth) < b.height * Math.sqrt(b.width * b.depth) ? a : b,
      );
      assert.ok(!kept.includes(smallest));
    }
    if (op === 'remove-group') assert.ok(kept.every((s) => s.group !== original.stones[2].group));
    if (op === 'open-space') assert.equal(new Set(kept.map((s) => s.group)).size, 4);
  }
});

test('blocked edits are atomic on full, crowded and singleton beds', () => {
  const base = original.stones[1];
  const withStones = (stones) => ({ ...original, garden: { width: 12, depth: 5 }, stones });
  const noRoom = withStones(
    [-4, 0, 4].flatMap((x) =>
      [-1.24, 1.24].map((z) => ({ ...base, x, z, rotation: 0, width: 5, depth: 4 })),
    ),
  );
  const one = withStones([{ ...base, x: 0, z: 0 }]);
  const almostFull = withStones(Array.from({ length: 47 }, () => ({ ...base, x: 0, z: 0 })));
  const allIds = withStones(
    Array.from({ length: 32 }, (_, i) => ({ ...base, group: i + 1, x: 0, z: 0 })),
  );
  for (const [config, ops] of [
    [noRoom, ['companion', 'echo', 'triad', 'pair']],
    [one, ['remove-stone', 'thin', 'remove-group', 'open-space']],
    [almostFull, ['pair', 'triad']],
    [allIds, ['pair', 'triad']],
  ]) {
    const snapshot = structuredClone(config);
    for (const operation of ops) {
      const result = editComposition(config, { operation, seed: 22, stoneIndex: 0 });
      assert.equal(result.ok, false, operation);
      assert.equal(result.config, config);
      assert.ok(result.message);
      assert.deepEqual(config, snapshot);
    }
  }
  assert.equal(editComposition(one, { operation: 'companion', stoneIndex: 3 }).ok, false);
});
