import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../kyoto-gardens/', import.meta.url);
const gardens = JSON.parse(readFileSync(new URL('gardens.json', root), 'utf8'));
const originals = JSON.parse(readFileSync(new URL('originals/sha256.json', root), 'utf8'));
const originalHtml = readFileSync(new URL('originals/kyoto-100-gardens-map (1).html', root), 'utf8');
const imported = JSON.parse(originalHtml.match(/const G = (\[.*?\]);/s)[1]);

test('all 100 original entries, video timestamps and 300 photo bytes survive the import', () => {
  assert.equal(new Set(gardens.map(g => g.n)).size,gardens.length);
  assert.equal(new Set(gardens.map(g => g.id)).size,gardens.length);
  let photos = 0;
  for (const original of imported) {
    const g = gardens.find(g => g.n === original.n);
    assert(g, `missing imported entry ${original.n}`);
    assert.equal(g.tsec, original.tsec);
    assert.equal(g.photos.length, original.imgs.length);
    for (const [i, photo] of g.photos.entries()) {
      assert.match(photo, /^photos\/\d{3}-\d\.jpg$/);
      assert.deepEqual(readFileSync(new URL(photo, root)), Buffer.from(original.imgs[i].split(',')[1], 'base64'));
      photos++;
    }
  }
  assert.equal(photos, 300);
});

test('each entry has a place-name Google Maps link and scoped, sourced history or explicit unknowns', () => {
  for (const g of gardens) {
    assert(g.rels.every(r => gardens.some(target => target.n === r.n)), `dangling relationship in ${g.n}`);
    const url = new URL(g.mapsUrl);
    assert.equal(url.origin, 'https://www.google.com');
    assert.equal(url.pathname, '/maps/search/');
    assert.equal(url.searchParams.get('api'), '1');
    assert.equal(url.searchParams.get('query'), g.mapsQuery);
    assert.match(g.mapsQuery, /京都/);
    const h = g.history;
    assert(Array.isArray(h.sources));
    for (const source of h.sources) {
      assert(source.title.trim());
      assert.equal(new URL(source.url).protocol, 'https:');
    }
    for (const fact of [h.built,h.garden,...h.rebuilt]) {
      assert(fact.scope.trim(), `missing date scope: ${g.n}`);
      assert(Array.isArray(fact.sources));
      assert(fact.sources.every(i => Number.isInteger(i) && h.sources[i]), `invalid source reference: ${g.n}`);
      if (fact.date === null) assert.equal(fact.sources.length,0);
      else {
        assert.equal(typeof fact.date,'string');
        assert(fact.date.length > 0);
        assert(fact.sources.length > 0, `unsourced date: ${g.n}`);
      }
    }
  }
  assert.match(gardens.find(g => g.n === 95).mapsQuery, /知恩院.*友禅苑/);
  assert.match(gardens.find(g => g.n === 15).mapsQuery, /南禅寺.*最勝院/);
});

test('both original standalone exports remain unchanged', () => {
  assert.equal(Object.keys(originals).length,2);
  for (const [name, expected] of Object.entries(originals)) {
    const actual = createHash('sha256').update(readFileSync(new URL(`originals/${name}`,root))).digest('hex');
    assert.equal(actual, expected, name);
  }
});
