import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DAY,emptyProgress,schedule,selectPlaces,createRound,recordAttempt,roundStats,finishRound,validateProgress,guessMatches} from '../kyoto-gardens/flashcards/repetition.mjs';
const now=1_800_000_000_000;
const places=Array.from({length:5},(_,i)=>({id:`place-${i}`,n:i+1,name:`Place ${i}`,photos:['a.jpg','b.jpg'],externalPhotos:i<2?[{path:'extra.jpg'}]:[],affiliation:{schoolId:i<3?'zen':'other'}}));
const settings={size:5,mode:'due-new',source:'mixed',school:'all'};
const fresh=()=>({...emptyProgress(),active:createRound(places,{},settings,now,()=>.5,'test-round')});
test('reviews extend remembered intervals while a lapse returns to a short learning interval',()=>{
  const first=schedule(null,'good',now);assert.equal(first.dueAt,now+DAY);
  const second=schedule(first,'good',now+DAY);assert.equal(second.intervalDays,3);
  const third=schedule(second,'good',now+4*DAY);assert.equal(third.intervalDays,8);
  const failed=schedule(third,'again',now+12*DAY);assert.equal(failed.dueAt,now+12*DAY+600_000);assert.equal(failed.lapses,1);assert.equal(failed.streak,0);
  assert.equal(schedule(null,'easy',now).intervalDays,4);
  assert.equal(schedule({...third,intervalDays:364},'easy',now).intervalDays,365);
});
test('due cards precede new cards; future reviews, filters, and photo availability are respected',()=>{
  const cards={'place-0':schedule(null,'good',now),'place-1':{...schedule(null,'good',now),dueAt:now-1}};
  const rows=selectPlaces(places,cards,settings,now,()=>.5);
  assert.equal(rows[0].id,'place-1');assert(!rows.some(p=>p.id==='place-0'));
  assert.deepEqual(selectPlaces(places,cards,{...settings,mode:'due'},now).map(p=>p.id),['place-1']);
  assert.equal(selectPlaces(places,{}, {...settings,source:'external'},now).length,2);
  assert(selectPlaces(places,{}, {...settings,school:'zen'},now).every(g=>g.affiliation.schoolId==='zen'));
  assert.equal(selectPlaces([{...places[0],photos:[]}],{}, {...settings,source:'video'},now).length,0);
  assert.equal(createRound([],{},settings,now),null);
});
test('a missed place is retried later only once, and the round survives JSON serialization',()=>{
  let p=fresh();const first=p.active.queue[0].placeId;
  p=recordAttempt(p,{rating:'again',now,source:'external'});
  assert.equal(p.active.queue[4].placeId,first);assert.equal(p.active.queue[4].repeat,true);
  p=validateProgress(JSON.parse(JSON.stringify(p)));
  while(p.active){p=recordAttempt(p,{rating:p.active.queue[p.active.index].repeat?'again':'good',now:now+1000});}
  assert.equal(p.rounds[0].queue.length,6);assert.equal(p.cards[first].reviews,2);
  assert.equal(p.rounds[0].status,'completed');assert.equal(roundStats(p.rounds[0]).accuracy,80);
  assert.equal(roundStats(p.rounds[0]).repeats,1);
});
test('successful retries do not inflate first-attempt accuracy; photos share a place schedule',()=>{
  let p=fresh();const id=p.active.queue[0].placeId;p=recordAttempt(p,{rating:'again',now,source:'video'});
  while(p.active)p=recordAttempt(p,{rating:'good',now:now+5000,source:'external'});
  assert.equal(roundStats(p.rounds[0]).accuracy,80);assert.equal(Object.keys(p.cards).length,5);assert.equal(p.cards[id].reviews,2);
});
test('skipping leaves schedules unchanged, and ending a round preserves its partial history',()=>{
  let p=fresh();const id=p.active.queue[0].placeId;p=recordAttempt(p,{rating:'skip',now});assert.equal(p.cards[id],undefined);
  p=finishRound(p,now+1000);assert.equal(p.active,null);assert.equal(p.rounds[0].status,'ended');assert.equal(p.rounds[0].attempts.length,1);
  assert.equal(roundStats(p.rounds[0]).accuracy,null);assert.doesNotThrow(()=>validateProgress(p));
  const hard=finishRound(recordAttempt(fresh(),{rating:'hard',now}),now+1000);
  assert.equal(roundStats(hard.rounds[0]).accuracy,100);
});
test('backup validation rejects malformed schedules and round positions',()=>{
  const p=fresh();p.active.index=8;assert.throws(()=>validateProgress(p));
  const bad=emptyProgress();bad.cards['place-0']={...schedule(null,'good',now),dueAt:-1};assert.throws(()=>validateProgress(bad));
  bad.cards['place-0'].dueAt=Number.MAX_VALUE;assert.throws(()=>validateProgress(bad));
  assert.throws(()=>validateProgress({version:2}));assert.deepEqual(validateProgress(emptyProgress()),emptyProgress());
});
test('answers recognize kana, romanization, and parenthetical temple aliases',()=>{
  const p={name:'金閣寺（鹿苑寺）',kana:'きんかくじ',romaji:'KINKAKU-JI',aliases:[]};
  for(const answer of ['金閣寺','鹿苑寺','キンカクジ','kinkaku ji'])assert.equal(guessMatches(answer,p),true);
  assert.equal(guessMatches('',p),null);assert.equal(guessMatches('銀閣寺',p),false);
});
test('additional photos have valid catalogue identities, source credits, and unchanged file bytes',()=>{
  const root=new URL('../kyoto-gardens/',import.meta.url),gardens=JSON.parse(readFileSync(new URL('gardens.json',root)));
  const {photos}=JSON.parse(readFileSync(new URL('external-photos.json',root)));
  assert(photos.length>0);assert.equal(new Set(photos.map(p=>p.id)).size,photos.length);
  for(const p of photos){
    assert(gardens.some(g=>g.id===p.placeId));assert(p.author&&p.title&&p.license&&p.modified);
    assert.equal(new URL(p.sourceUrl).hostname,'commons.wikimedia.org');assert.equal(new URL(p.licenseUrl).protocol,'https:');
    assert.match(p.path,/^external-photos\/[\d-]+\.jpg$/);
    assert.equal(createHash('sha256').update(readFileSync(new URL(p.path,root))).digest('hex'),p.sha256);
  }
});
