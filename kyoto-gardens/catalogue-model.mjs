// Shared view logic. Places do not need a video, photos, or a numeric date.
export function normalizeQuery(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
}
export function sortYear(fact) {
  if (!fact || ['unknown','period','disputed','before','after'].includes(fact.precision)) return null;
  return Number.isInteger(fact.yearStart) && Number.isInteger(fact.yearEnd) ? fact.yearStart : null;
}
export function metricFact(place,metric) {
  if (metric !== 'rebuilt') return place.history?.[metric] ?? null;
  const events=place.history?.rebuilt ?? [];
  return events.filter(f=>sortYear(f)!==null).sort((a,b)=>sortYear(b)-sortYear(a))[0] ?? events[0] ?? null;
}
export function filterAndSort(places,{query='',style='全部',school='all',sort='video',direction='asc'}={}) {
  const q=normalizeQuery(query);
  const rows=places.filter(g=>{
    if (style!=='全部' && !g.style?.split('・').includes(style)) return false;
    if (school!=='all' && g.affiliation?.schoolId!==school) return false;
    const facts=[g.history?.built,g.history?.garden,...(g.history?.rebuilt ?? [])].filter(Boolean);
    const haystack=[g.n,g.name,g.kana,g.romaji,...(g.aliases??[]),g.style,g.features,g.techniques,g.story,g.affiliation?.school,g.affiliation?.denomination,...facts.flatMap(f=>[f.date??'未確認',f.scope])].join(' ');
    return !q || normalizeQuery(haystack).includes(q);
  });
  const collator=new Intl.Collator(sort==='name'?'ja':'zh-Hant',{numeric:true});
  function value(g) {
    if (sort==='video') return g.appearances?.[0]?.position ?? null;
    if (sort==='name') return g.kana || g.name;
    if (sort==='school') return ['unknown','secular'].includes(g.affiliation?.schoolId) ? null : `${g.affiliation?.school} ${g.affiliation?.denomination}`;
    return sortYear(metricFact(g,sort));
  }
  return rows.sort((a,b)=>{
    const av=value(a),bv=value(b);
    if(av===null || bv===null) return av===bv ? a.n-b.n : av===null ? 1 : -1;
    const cmp=typeof av==='number' ? av-bv : collator.compare(av,bv);
    return (direction==='desc'?-cmp:cmp) || a.n-b.n;
  });
}
export function histogram(places,metric='built',size=100,includeQualified=true) {
  const bins=new Map();let missing=0,qualified=0;
  for(const place of places) {
    const fact=metricFact(place,metric),year=sortYear(fact);
    if(year===null){missing++;continue;}
    if(!includeQualified && ['approximate','traditional','multiple'].includes(fact.precision)){qualified++;continue;}
    const start=Math.floor(year/size)*size;
    if(!bins.has(start))bins.set(start,{start,end:start+size-1,places:[]});
    bins.get(start).places.push(place);
  }
  const known=[...bins.keys()];
  if(known.length)for(let start=Math.min(...known);start<=Math.max(...known);start+=size)if(!bins.has(start))bins.set(start,{start,end:start+size-1,places:[]});
  return {bins:[...bins.values()].sort((a,b)=>a.start-b.start),missing,qualified,included:places.length-missing-qualified};
}
export function adjacentNumber(rows,current,delta) {
  if(!rows.length)return null;
  const index=rows.findIndex(g=>g.n===current);
  return rows[index<0 ? (delta>0?0:rows.length-1) : Math.max(0,Math.min(rows.length-1,index+delta))].n;
}
export function videoLink(place) {
  const first=place.appearances?.[0];
  return first ? `${first.url}${first.url.includes('?')?'&':'?'}t=${first.seconds}s` : null;
}
