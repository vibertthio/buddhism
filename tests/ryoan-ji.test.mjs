import test from 'node:test';
import assert from 'node:assert/strict';
import { original, validateConfig } from '../ryoan-ji/config.js';

test('the reference gravel bed and its five stone groups survive a JSON round trip', () => {
  const result = validateConfig(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(result, original);
  assert.equal(result.garden.width * result.garden.depth, 250);
  const counts = result.stones.reduce((groups, stone) => {
    groups.set(stone.group, (groups.get(stone.group) || 0) + 1);
    return groups;
  }, new Map());
  assert.deepEqual([...counts.values()], [5, 2, 3, 2, 3]);
});

test('edits produce independent, validated geometry in metres', () => {
  const model = validateConfig(original);
  model.stones[2].x += 1;
  model.sand.pattern = 'waves';
  model.wall.pattern = 'strata';
  model.pond.width += 10;
  const edited = validateConfig(model);
  assert.notEqual(edited.stones[2].x, original.stones[2].x);
  assert.equal(edited.pond.width, 62);
  assert.deepEqual(edited, model);
});

test('v1 layouts saved before rake widths and moss treatments keep their edits', () => {
  for (const pattern of ['islands', 'parallel', 'waves']) {
    const saved = structuredClone(original);
    saved.sand = { pattern, spacing: 0.23, angle: 37 };
    saved.moss = { enabled: false, margin: 0.42 };
    saved.stones = saved.stones.map(({ moss, ...stone }) => stone);
    saved.stones[0].x += 0.37;
    const restored = validateConfig(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(restored.sand, { ...saved.sand, islandWidth: 0.78, perimeterWidth: 0.62 });
    assert.deepEqual(restored.moss, { ...saved.moss, style: 'islands' });
    assert.deepEqual(
      restored.stones,
      saved.stones.map((stone) => ({ ...stone, moss: true }))
    );
    restored.stones[4].moss = false;
    assert.deepEqual(validateConfig(JSON.parse(JSON.stringify(restored))), restored);
    assert.equal(saved.stones[4].moss, undefined);
  }
});

test('a malformed imported layout cannot reach the geometry builders', () => {
  for (const change of [
    (m) => {
      m.stones[2].z = 7;
    },
    (m) => {
      m.stones[3].width = -1;
    },
    (m) => {
      m.stones = [];
    },
    (m) => {
      m.stones[1].group = 2.5;
    },
    (m) => {
      m.basin.height = NaN;
    },
    (m) => {
      m.kuri.depth = null;
    },
    (m) => {
      m.sand.pattern = ['waves'];
    },
    (m) => {
      m.moss.enabled = 'true';
    },
    (m) => {
      m.pond = undefined;
    },
  ]) {
    const draft = structuredClone(original);
    change(draft);
    assert.throws(() => validateConfig(draft));
  }
});
