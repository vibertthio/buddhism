// A small, transparent scheduler. One memory record belongs to a place, not a photo.
import {normalizeQuery} from '../catalogue-model.mjs';
export const DAY=86_400_000;
export const RATINGS=['again','hard','good','easy'];
export const RATING_LABELS={again:'再練一次',hard:'有點難',good:'記得',easy:'很熟'};
export const STORAGE_KEY='kyoto-gardens-practice-v1';
export function emptyProgress(){return {version:1,cards:{},rounds:[],active:null,settings:{size:10,mode:'due-new',source:'mixed',school:'all'}};}
export function schedule(previous,rating,now=Date.now()){
  if(!RATINGS.includes(rating))throw new Error('Unknown rating');
  const old=previous??{reviews:0,lapses:0,streak:0,intervalDays:0,ease:2.5};
  let intervalDays=0,ease=old.ease,delay=10*60_000;
  if(rating==='hard'){intervalDays=Math.max(1,Math.ceil(old.intervalDays*1.2));ease=Math.max(1.3,ease-.15);}
  if(rating==='good')intervalDays=old.intervalDays===0?1:old.intervalDays<=1?3:Math.ceil(old.intervalDays*ease);
  if(rating==='easy'){intervalDays=old.intervalDays===0?4:Math.max(4,Math.ceil(old.intervalDays*ease*1.3));ease=Math.min(3,ease+.15);}
  if(rating==='again')ease=Math.max(1.3,ease-.2);
  intervalDays=Math.min(365,intervalDays);
  if(intervalDays)delay=intervalDays*DAY;
  return {reviews:old.reviews+1,lapses:old.lapses+(rating==='again'?1:0),streak:['good','easy'].includes(rating)?old.streak+1:0,
    intervalDays,ease:Math.round(ease*100)/100,dueAt:now+delay,lastReview:now,lastRating:rating};
}
export function shuffle(items,random=Math.random){
  const rows=[...items];for(let i=rows.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]];}return rows;
}
export function selectPlaces(places,cards,{size=10,mode='due-new',school='all',source='mixed'}={},now=Date.now(),random=Math.random){
  const pool=places.filter(g=>(source==='external'?g.externalPhotos?.length>0:source==='video'?g.photos?.length>0:(g.photos?.length>0||g.externalPhotos?.length>0))&&(school==='all'||g.affiliation.schoolId===school));
  const due=pool.filter(g=>cards[g.id]&&cards[g.id].dueAt<=now).sort((a,b)=>cards[a.id].dueAt-cards[b.id].dueAt);
  const fresh=shuffle(pool.filter(g=>!cards[g.id]),random);
  const rows=mode==='all'?shuffle(pool,random):mode==='due'?due:[...due,...fresh];
  return rows.slice(0,Math.max(1,Math.min(100,Number(size)||10)));
}
export function createRound(places,cards,settings,now=Date.now(),random=Math.random,id=`round-${now}-${Math.random().toString(36).slice(2,9)}`){
  const chosen=selectPlaces(places,cards,settings,now,random);
  if(!chosen.length)return null;
  return {id,startedAt:now,finishedAt:null,status:'active',settings:{...settings},target:chosen.length,index:0,attempts:[],
    queue:chosen.map((g,i)=>{const source=settings.source==='external'||(!g.photos?.length)||(settings.source==='mixed'&&g.externalPhotos?.length&&i%2)?'external':'video';return {placeId:g.id,repeat:false,photoIndex:Math.floor(random()*(source==='external'?g.externalPhotos.length:g.photos.length)),requestedSource:source};})};
}
export function recordAttempt(progress,{rating,guess='',source='video',now=Date.now(),elapsedMs=0}){
  if(!RATINGS.includes(rating)&&rating!=='skip')throw new Error('Unknown rating');
  const next=structuredClone(progress),round=next.active;
  if(!round||round.status!=='active'||round.index>=round.queue.length)throw new Error('No active card');
  const item=round.queue[round.index];
  let memory=null;
  if(rating!=='skip')memory=next.cards[item.placeId]=schedule(next.cards[item.placeId],rating,now);
  round.attempts.push({placeId:item.placeId,rating,guess:String(guess).slice(0,200),source:source==='external'?'external':'video',
    reviewedAt:now,elapsedMs:Math.max(0,Math.min(elapsedMs,3_600_000)),repeat:item.repeat,nextDueAt:memory?.dueAt??null});
  // One extra retrieval per missed place, after up to three other cards; no endless loop.
  if(rating==='again'&&!item.repeat)round.queue.splice(Math.min(round.queue.length,round.index+4),0,{...item,repeat:true,photoIndex:item.photoIndex+1});
  round.index++;
  if(round.index===round.queue.length){round.status='completed';round.finishedAt=now;next.rounds.push(round);next.active=null;}
  return next;
}
export function finishRound(progress,now=Date.now()){
  const next=structuredClone(progress);if(next.active){next.active.status='ended';next.active.finishedAt=now;next.rounds.push(next.active);next.active=null;}return next;
}
export function roundStats(round){
  const first=round.attempts.filter(a=>!a.repeat&&a.rating!=='skip');
  const remembered=first.filter(a=>['hard','good','easy'].includes(a.rating)).length;
  return {answered:new Set(round.attempts.filter(a=>!a.repeat).map(a=>a.placeId)).size,attempts:round.attempts.length,
    remembered,firstAttempts:first.length,accuracy:first.length?Math.round(remembered/first.length*100):null,
    again:round.attempts.filter(a=>a.rating==='again').length,skipped:round.attempts.filter(a=>a.rating==='skip').length,
    repeats:round.attempts.filter(a=>a.repeat).length,durationMs:round.attempts.reduce((sum,a)=>sum+a.elapsedMs,0)};
}
export function progressStats(places,cards,now=Date.now()){
  const records=places.map(g=>cards[g.id]).filter(Boolean);
  return {total:places.length,seen:records.length,new:places.length-records.length,due:records.filter(c=>c.dueAt<=now).length,
    growing:records.filter(c=>c.streak>=3&&c.intervalDays>=7).length};
}
export function guessMatches(guess,place){
  const normalize=s=>normalizeQuery(s).replace(/[\s\p{P}]/gu,'');
  if(!normalize(guess))return null;
  const names=[place.name,place.kana,place.romaji,...(place.aliases??[])];
  for(const name of [...names]){const parts=name?.match(/^(.+?)[（(](.+?)[）)]$/);if(parts)names.push(parts[1],parts[2]);}
  return names.some(name=>normalize(name)===normalize(guess));
}
export function intervalLabel(memory,now=Date.now()){
  const minutes=Math.max(1,Math.round((memory.dueAt-now)/60_000));
  return minutes<60?`${minutes} 分鐘`:`${Math.max(1,Math.round(minutes/1440))} 天`;
}
export function validateProgress(data){
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const number=value=>Number.isFinite(value)&&value>=0;
  const timestamp=value=>number(value)&&value<=8_640_000_000_000_000;
  const id=value=>typeof value==='string'&&/^[a-z0-9-]+$/i.test(value)&&value.length<150;
  if(!object(data)||data.version!==1||!object(data.cards)||!Array.isArray(data.rounds))throw new Error('不是有效的京都練習備份。');
  for(const [key,c] of Object.entries(data.cards)){
    if(!id(key)||!object(c)||!['reviews','lapses','streak','intervalDays','ease'].every(k=>number(c[k]))||!timestamp(c.dueAt)||!timestamp(c.lastReview)||!RATINGS.includes(c.lastRating)||c.ease<1.3||c.ease>3||c.intervalDays>365)throw new Error('卡片排程資料不完整。');
  }
  for(const r of [...data.rounds,...(data.active?[data.active]:[])]){
    if(!object(r)||!id(r.id)||!['active','completed','ended'].includes(r.status)||!timestamp(r.startedAt)||!Array.isArray(r.queue)||!r.queue.length||r.queue.length>200||!Array.isArray(r.attempts)||!Number.isInteger(r.index)||r.index<0||r.index>r.queue.length||r.attempts.length!==r.index||!Number.isInteger(r.target)||r.target<1||r.target>100)throw new Error('回合資料不完整。');
    for(const q of r.queue)if(!id(q.placeId)||typeof q.repeat!=='boolean'||!Number.isInteger(q.photoIndex)||q.photoIndex<0||!['video','external'].includes(q.requestedSource))throw new Error('回合卡片無效。');
    for(const [i,a] of r.attempts.entries())if(!id(a.placeId)||a.placeId!==r.queue[i].placeId||a.repeat!==r.queue[i].repeat||![...RATINGS,'skip'].includes(a.rating)||!timestamp(a.reviewedAt)||!number(a.elapsedMs)||(a.nextDueAt!==null&&!timestamp(a.nextDueAt))||typeof a.repeat!=='boolean'||!['video','external'].includes(a.source)||typeof a.guess!=='string')throw new Error('練習紀錄無效。');
    if(r.status==='completed'&&r.index!==r.queue.length)throw new Error('已完成的回合缺少作答紀錄。');
  }
  if(data.active&&(data.active.status!=='active'||data.active.index>=data.active.queue.length))throw new Error('未完成的回合無效。');
  if(data.rounds.some(r=>r.status==='active'))throw new Error('已儲存回合的狀態無效。');
  const defaults=emptyProgress(),s=object(data.settings)?data.settings:{};
  const settings={size:[5,10,20,30,100].includes(s.size)?s.size:10,mode:['due-new','due','all'].includes(s.mode)?s.mode:'due-new',source:['video','external','mixed'].includes(s.source)?s.source:'mixed',school:id(s.school)?s.school:'all'};
  return {...data,active:data.active??null,settings:{...defaults.settings,...settings}};
}
