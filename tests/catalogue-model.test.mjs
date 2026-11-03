import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterAndSort,metricFact,sortYear,histogram,adjacentNumber,videoLink,normalizeQuery} from '../kyoto-gardens/catalogue-model.mjs';
const gardens=JSON.parse(readFileSync(new URL('../kyoto-gardens/gardens.json',import.meta.url)));
const fact=(start,end=start,precision='exact')=>({yearStart:start,yearEnd:end,precision});
const place=(n,start,precision='exact')=>({n,name:`Place ${n}`,kana:'',style:'',affiliation:{schoolId:'test'},history:{built:fact(start,start,precision),rebuilt:[]},appearances:[]});

test('date ordering keeps unconfirmed/open/contested dates last in both directions',()=>{
  const rows=[place(1,null,'unknown'),place(2,1600),place(3,800),place(4,1200,'disputed'),place(5,1700,'after')];
  assert.deepEqual(filterAndSort(rows,{sort:'built'}).map(g=>g.n),[3,2,1,4,5]);
  assert.deepEqual(filterAndSort(rows,{sort:'built',direction:'desc'}).map(g=>g.n),[2,3,1,4,5]);
  assert.equal(sortYear(fact(1600,1650,'range')),1600);
  assert.equal(sortYear(fact(null,1687,'before')),null);
});
test('histogram counts each place once and reports excluded dates without turning unknowns into zero',()=>{
  const rows=[place(1,1600),place(2,1650,'traditional'),place(3,null,'period'),place(4,1701)];
  const result=histogram(rows,'built',100,false);
  assert.equal(result.included,2);assert.equal(result.missing,1);assert.equal(result.qualified,1);
  assert.deepEqual(result.bins.map(b=>[b.start,b.places.length]),[[1600,1],[1700,1]]);
  assert.equal(histogram([]).bins.length,0);
  assert.equal(histogram([place(1,null,'unknown')]).included,0);
});
test('latest rebuilding uses the recorded event dates, not source-review dates',()=>{
  const g={history:{rebuilt:[fact(1600),fact(2022),fact(1900,1950,'disputed')]}};
  assert.equal(sortYear(metricFact(g,'rebuilt')),2022);
});
test('kana search works in both scripts; family filters and ordering compose',()=>{
  assert.equal(normalizeQuery('キンカクジ'),normalizeQuery('きんかくじ'));
  assert(filterAndSort(gardens,{query:'キンカクジ'}).some(g=>g.n===54));
  assert(filterAndSort(gardens,{query:'りょうせんあん'}).some(g=>g.n===89));
  const rows=filterAndSort(gardens,{school:'soto',sort:'built'});
  assert(rows.length>=3);assert(rows.every(g=>g.affiliation.schoolId==='soto'));
  assert(rows.every((g,i)=>i===0||sortYear(g.history.built)>=sortYear(rows[i-1].history.built)));
});
test('arrow navigation follows the visible sort, stops at boundaries, and handles empty results',()=>{
  const rows=[{n:54},{n:7},{n:2}];
  assert.equal(adjacentNumber(rows,54,1),7);assert.equal(adjacentNumber(rows,7,-1),54);
  assert.equal(adjacentNumber(rows,2,1),2);assert.equal(adjacentNumber(rows,54,-1),54);
  assert.equal(adjacentNumber(rows,null,1),54);assert.equal(adjacentNumber([],54,1),null);
});
test('a new place can have no video; every imported place retains a valid reading',()=>{
  assert.equal(videoLink({appearances:[]}),null);
  assert(gardens.filter(g=>g.n<=100).every(g=>g.id&&g.kana&&/^[\p{Script=Hiragana}\p{Script=Katakana}ー\s（）]+$/u.test(g.kana)));
  const rokuoin=gardens.find(g=>g.id==='kyoto-rokuo-in');
  assert.deepEqual([rokuoin.lat,rokuoin.lng],[35.016477,135.684627]);
  assert.match(rokuoin.locationNote,/使用者/);
});
