import {filterAndSort,metricFact,sortYear,histogram,adjacentNumber,videoLink} from './catalogue-model.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const external=(url,text,cls='')=>`<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
const phoneLayout=matchMedia('(max-width:900px)');
const catalogueHeader=$('side').querySelector('header'),viewTabs=document.querySelector('.view-tabs');
function syncLayout(){
  if(phoneLayout.matches){$('app').prepend(viewTabs);viewTabs.after(catalogueHeader);}
  else {$('workspace').prepend(viewTabs);$('side').prepend(catalogueHeader);}
}
function scrollOnPhone(element){if(phoneLayout.matches&&element)requestAnimationFrame(()=>element.scrollIntoView({block:'start',behavior:'instant'}));}
syncLayout();phoneLayout.addEventListener('change',syncLayout);
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
let prefs={};try{prefs=JSON.parse(localStorage.getItem('kyoto-catalogue-ui')||'{}');}catch{}
const state={query:'',style:'全部',school:prefs.school||'all',sort:prefs.sort||'video',direction:prefs.direction||'asc',view:new URL(location.href).searchParams.get('view')||prefs.view||'map',cluster:prefs.cluster!==false,keepMapView:prefs.keepMapView!==false,bucket:null,metric:'built',bin:100,qualified:true};
let gardens=[],byNumber=new Map(),markers=new Map(),map,layer,selectionMarker,selected=null,cursor=null;
function savePrefs(){try{localStorage.setItem('kyoto-catalogue-ui',JSON.stringify({...prefs,school:state.school,sort:state.sort,direction:state.direction,view:state.view,cluster:state.cluster,keepMapView:state.keepMapView}));}catch{}}
function visibleGardens(includeBucket=true){
  const rows=filterAndSort(gardens,state);
  if(!includeBucket||!state.bucket)return rows;
  return rows.filter(g=>{
    const fact=metricFact(g,state.metric),year=sortYear(fact);
    return year!==null&&year>=state.bucket.start&&year<=state.bucket.end&&(state.qualified||!['approximate','traditional','multiple'].includes(fact.precision));
  });
}
function showList(updateHash=true){
  markers.get(selected)?.closeTooltip();selectionMarker?.remove();selectionMarker=null;selected=null;$('detail').hidden=true;$('list').hidden=false;
  if(updateHash)history.replaceState(null,'',location.pathname+location.search);
}
function resetFilters(){state.query='';state.style='全部';state.school='all';state.bucket=null;$('search').value='';syncControls();renderAll();}
function syncControls(){
  $('sort-by').value=state.sort;$('sort-direction').value=state.direction;$('school-filter').value=state.school;
  $('active-filter').textContent=state.style;
  $('chips').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===state.style)));
  $('cluster-toggle').checked=state.cluster;
  $('keep-map-view').checked=state.keepMapView;
}
function renderList(){
  const rows=visibleGardens();
  $('count').textContent=`${rows.length} / ${gardens.length} 個項目 · 年代與宗派附來源`;
  $('bucket-filter').hidden=!state.bucket;
  $('bucket-filter').innerHTML=state.bucket?`時間範圍 ${state.bucket.start}–${state.bucket.end} <button data-clear-bucket>清除 ×</button>`:'';
  $('list').innerHTML=rows.map(g=>`<article class="item${cursor===g.n?' selected':''}">
    <div class="row-top"><h2><button class="item-title" data-garden="${g.n}"><span class="no">${String(g.n).padStart(2,'0')}</span><span>${esc(g.name)}</span></button></h2>${videoLink(g)?external(videoLink(g),`▶ ${g.time}`,'row-time'):'<span class="no-video">無影片</span>'}</div>
    <p class="row-kana" lang="ja">${esc(g.kana||'讀音待補')}</p>
    <p class="style">${esc(g.affiliation.denomination||g.affiliation.school)} · ${esc(g.style)}</p>
    <dl class="row-dates"><div><dt>創建／建造</dt><dd>${esc(g.history.built.date||'未確認')}</dd></div><div><dt>重建／修復</dt><dd>${esc(g.history.rebuilt.map(r=>r.date).join('、')||'未確認')}</dd></div></dl>
    ${external(g.mapsUrl,'Google Maps ↗','row-map')}</article>`).join('')||'<p class="empty">沒有符合的項目。請調整搜尋、宗派或風格篩選。</p>';
}
function renderMap(){
  if(!map)return;
  if(layer){map.removeLayer(layer);layer.clearLayers();}
  layer=state.cluster&&L.markerClusterGroup?L.markerClusterGroup({maxClusterRadius:38}):L.featureGroup();
  visibleGardens().forEach(g=>layer.addLayer(markers.get(g.n)));
  map.addLayer(layer);$('map-view').dataset.markerMode=state.cluster&&L.markerClusterGroup?'clustered':'individual';
}
function setupMap(){
  if(!window.L){$('map-note').textContent='地圖元件未載入；仍可使用目錄與 Google Maps。';return;}
  map=L.map('map',{keyboard:false}).setView([35.02,135.76],12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19}).addTo(map).on('tileerror',()=>{$('map-note').textContent='部分底圖未載入；可使用 Google Maps 連結。';});
  gardens.forEach(g=>{
    const icon=L.divIcon({className:'',html:`<div class="pin${g.approx?' approx':''}">${g.n}</div>`,iconSize:[27,27],iconAnchor:[13,13]});
    const marker=L.marker([g.lat,g.lng],{icon,title:`${g.n}. ${g.name}`,alt:g.name}).bindTooltip(`${g.n}. ${esc(g.name)}<br><span lang="ja">${esc(g.kana)}</span>`);
    marker.on('click',()=>showDetail(g.n,false));markers.set(g.n,marker);
  });
  new ResizeObserver(()=>{if(state.view==='map')map.invalidateSize({pan:false});}).observe($('map-view'));
}
function dateEvent(fact,g){
  return `<div class="date-event"><strong>${esc(fact.date||'未確認')}</strong><p>${esc(fact.scope)} ${fact.sources.map(i=>external(g.history.sources[i].url,`[${i+1}]`,'source-ref')).join('')}</p></div>`;
}
function showDetail(n,pan=true,updateHash=true){
  const g=byNumber.get(n);if(!g)return;
  if(!visibleGardens().some(row=>row.n===n))resetFilters();
  markers.get(selected)?.closeTooltip();selected=n;cursor=n;
  const h=g.history,rows=visibleGardens(),position=rows.findIndex(row=>row.n===n),photos=g.photos||[];
  $('list').hidden=true;$('detail').hidden=false;
  $('detail').innerHTML=`<div class="detail-nav"><button class="back" id="back">← 清單</button><span>${position+1} / ${rows.length}</span><button data-step="-1" aria-label="上一個項目" ${position===0?'disabled':''}>↑ 上一個</button><button data-step="1" aria-label="下一個項目" ${position===rows.length-1?'disabled':''}>↓ 下一個</button></div>
    ${photos.length?`<img class="photo" id="main-photo" src="${esc(photos[0])}" alt="${esc(g.name)}，圖片 1"><div class="thumbnails">${photos.map((photo,i)=>`<button class="thumb" data-photo="${i}" aria-label="${esc(g.name)}，照片 ${i+1}" aria-pressed="${i===0}"><img src="${esc(photo)}" alt="" loading="lazy"></button>`).join('')}</div>`:''}
    <div class="pad"><h2>${g.n}. ${esc(g.name)}</h2><p class="kana" lang="ja">${esc(g.kana||'讀音待補')}</p>
    <p class="meta">${esc(g.romaji)} · ${esc(g.style)}${g.approx?' · 約略位置':''}</p>
    <p class="denomination">${esc(g.affiliation.denomination||g.affiliation.school)}${g.siteGroup?` · ${esc(g.siteGroup)}`:''}</p>
    <div class="actions">${external(g.mapsUrl,'在 Google Maps 開啟 ↗','map-link')}${g.appearances.map(a=>external(`${a.url}${a.url.includes('?')?'&':'?'}t=${a.seconds}s`,`▶ 影片 ${Math.floor(a.seconds/60)}:${String(a.seconds%60).padStart(2,'0')}`,'video-link')).join('')}</div>
    ${g.id==='kyoto-ryoan-ji'?'<p><a class="map-link" href="../ryoan-ji/">走進龍安寺 3D 石庭 ↗</a></p>':''}
    ${g.id==='kyoto-kennin-ji'?'<p><a class="map-link" href="../kennin-ji/">走進建仁寺 3D 寺院 ↗</a></p>':''}
    ${g.locationNote?`<p class="explanation location-note">${esc(g.locationNote)}</p>`:''}
    <section class="dates" aria-label="建造與重建年代"><div class="date-block"><h3>創建／建造</h3>${dateEvent(h.built,g)}</div><div class="date-block"><h3>庭園形成</h3>${dateEvent(h.garden,g)}</div><div class="date-block"><h3>重建／修復／移築</h3>${h.rebuilt.length?h.rebuilt.map(r=>dateEvent(r,g)).join(''):'<div class="date-event"><strong>未確認</strong><p>所查來源未提供有年份的紀錄；不代表從未重建。</p></div>'}</div></section>
    <p class="explanation">創建、作庭與現存建築可能相隔數百年。保留區間、推定與寺傳；每筆紀錄註明對象。</p>
    <details class="sources"><summary>年代資料來源 · ${h.sources.length} 項</summary><ol>${h.sources.map(s=>`<li>${external(s.url,s.title)}</li>`).join('')}</ol><p class="explanation">查閱日期：${esc(h.reviewed)}</p></details>
    <details class="sources"><summary>宗派系統：${esc(g.affiliation.school)}</summary><p>${esc(g.affiliation.denomination)}</p><p class="explanation">${esc(g.affiliation.note||'依現宗派系統分類；不代表創建時的宗派。')}</p><ul>${g.affiliation.sources.map(s=>`<li>${external(s.url,s.title)}</li>`).join('')}</ul></details>
    <h3>特色簡介</h3><p>${esc(g.features)}</p><h3>庭園設計技巧</h3><p>${esc(g.techniques)}</p>
    <details class="notes"><summary>歷史故事與原始筆記</summary><h3>歷史故事</h3><p>${esc(g.story)}</p><h3>變化與現況</h3><p>${esc(g.changes)}</p><p class="explanation">保留原始影片筆記並修正查明的誤植；年代以附來源欄位為準。</p></details>
    <h3>關聯庭園</h3><div>${g.rels.map(r=>{const target=byNumber.get(r.n);return target?`<button class="rel" data-garden="${r.n}">${r.n}. ${esc(target.name)}<small>${esc(r.why)}</small></button>`:'';}).join('')||'<p class="explanation">暫無關聯項目。</p>'}</div></div>`;
  $('detail').scrollTop=0;scrollOnPhone($('detail'));
  if(updateHash&&location.hash!==`#garden-${n}`)history.replaceState(null,'',`#garden-${n}`);
  if(map){
    // Cancel any earlier flight; selection stays independent of marker clustering.
    map.stop();markers.get(n)?.closeTooltip();
    const icon=L.divIcon({className:'selection-marker',html:`<div class="pin selected-pin">${g.n}</div>`,iconSize:[27,27],iconAnchor:[13,13]});
    const label=`${g.n}. ${esc(g.name)}<br><span lang="ja">${esc(g.kana)}</span>`;
    if(selectionMarker)selectionMarker.setLatLng([g.lat,g.lng]).setIcon(icon).setTooltipContent(label);
    else selectionMarker=L.marker([g.lat,g.lng],{icon,interactive:false,keyboard:false,zIndexOffset:1000})
      .bindTooltip(label,{permanent:true,className:'selection-tooltip'}).addTo(map);
    if(pan)map.flyTo([g.lat,g.lng],Math.max(map.getZoom(),15),{animate:motion(),duration:.5});
  }
}
function navigate(delta){const n=adjacentNumber(visibleGardens(),selected??cursor,delta);if(n!==null)showDetail(n,!state.keepMapView);}
function renderTable(){
  const columns=[['name','名稱／讀音'],['school','宗派系統／支派'],['built','創建／建造'],['garden','庭園形成'],['rebuilt','最近重建／修復'],['video','影片']];
  $('sort-table').innerHTML=`<p class="comparison-note">區間依起始年排序。只有時代、爭議年份或開放區間者置後；「最近」僅指資料庫已收錄的記錄。</p><div class="table-scroll"><table><thead><tr>${columns.map(([key,label])=>`<th scope="col" aria-sort="${state.sort===key?(state.direction==='asc'?'ascending':'descending'):'none'}"><button data-sort="${key}">${label}${state.sort===key?(state.direction==='asc'?' ↑':' ↓'):''}</button></th>`).join('')}<th scope="col">地圖</th></tr></thead><tbody>${visibleGardens().map(g=>`<tr><td data-label="名稱／讀音"><button class="table-name" data-garden="${g.n}"><span class="no">${g.n}</span>${esc(g.name)}<small lang="ja">${esc(g.kana)}</small></button></td><td data-label="宗派系統／支派">${esc(g.affiliation.school)}<small>${esc(g.affiliation.denomination)}</small></td>${['built','garden','rebuilt'].map(key=>`<td data-label="${{built:'創建／建造',garden:'庭園形成',rebuilt:'最近重建／修復'}[key]}">${esc(metricFact(g,key)?.date||'未確認')}</td>`).join('')}<td data-label="影片段落">${videoLink(g)?external(videoLink(g),g.time):'—'}</td><td data-label="地圖">${external(g.mapsUrl,'Maps ↗')}</td></tr>`).join('')}</tbody></table></div>${visibleGardens().length?'':'<p class="empty">目前沒有符合篩選的項目。</p>'}`;
}
function renderTime(){
  const base=visibleGardens(false),data=histogram(base,state.metric,state.bin,state.qualified),max=Math.max(1,...data.bins.map(b=>b.places.length));
  const schoolCounts=new Map();base.forEach(g=>{const key=g.affiliation.schoolId;if(!schoolCounts.has(key))schoolCounts.set(key,{...g.affiliation,count:0});schoolCounts.get(key).count++;});
  $('time-chart').innerHTML=`<div class="time-stats"><div><strong>${data.included}</strong><span>納入分布</span></div><div><strong>${data.missing}</strong><span>無可比較年份</span></div><div><strong>${data.qualified}</strong><span>推定／寺傳已排除</span></div></div>
    <p class="comparison-note">每筆區間取起始年（不是確切竣工年）。時代名稱、爭議年份與「某年以後／以前」不納入。左右滑動查看各年代；點選柱狀篩選目錄。</p>
    ${data.included?`<div class="chart-scroll"><div class="histogram" style="--bins:${data.bins.length}">${data.bins.map(b=>`<button class="bar-column${state.bucket?.start===b.start?' active':''}" data-bucket="${b.start}" aria-pressed="${state.bucket?.start===b.start}" aria-label="${b.start}至${b.end}年，${b.places.length}個項目" ${b.places.length?'':'disabled'}><span class="bar-track"><span class="bar" style="height:${b.places.length/max*100}%"><span class="bar-count">${b.places.length||''}</span></span></span><span class="bar-year">${b.start}<br><small>–${b.end}</small></span></button>`).join('')}</div></div>`:'<p class="empty">目前沒有可比較的數字年代。可切換年代欄位或調整篩選。</p>'}
    <div class="distribution-caption">${state.bucket?`已選 ${state.bucket.start}–${state.bucket.end} 年 <button data-clear-bucket>顯示全部年代</button>`:'橫軸：西元年份 · 縱軸：目錄項目數'}</div>
    <h3 class="school-heading">目前篩選的宗派與場所</h3><div class="school-counts">${[...schoolCounts.values()].sort((a,b)=>b.count-a.count).map(s=>`<button data-school="${s.schoolId}"><i style="background:${esc(s.color)}"></i>${esc(s.school)}<strong>${s.count}</strong></button>`).join('')}</div>
    <p class="comparison-note">宗派是現在的分類，並未推定為歷史上一直不變。一般邸園與神社另列。</p>`;
}
function renderAll(){renderList();renderMap();renderTable();renderTime();}
function switchView(view,updateURL=true){
  state.view=['map','sort','time'].includes(view)?view:'map';
  $('app').dataset.view=state.view;
  for(const key of ['map','sort','time'])$(`${key}-view`).hidden=state.view!==key;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.view)));
  if(state.view==='map'&&map)requestAnimationFrame(()=>map.invalidateSize({pan:false}));
  if(updateURL){const url=new URL(location.href);if(state.view==='map')url.searchParams.delete('view');else url.searchParams.set('view',state.view);history.replaceState(null,'',url);}
  savePrefs();
  if(updateURL&&phoneLayout.matches)window.scrollTo({top:0,behavior:'instant'});
}
function syncHash(){const match=location.hash.match(/^#garden-(\d+)$/);if(match&&byNumber.has(Number(match[1])))showDetail(Number(match[1]),true,false);else showList(false);}
function filterChanged(){state.bucket=null;showList();syncControls();renderAll();savePrefs();}
$('search').addEventListener('input',event=>{state.query=event.target.value;filterChanged();});
$('sort-by').addEventListener('change',event=>{state.sort=event.target.value;filterChanged();});
$('sort-direction').addEventListener('change',event=>{state.direction=event.target.value;filterChanged();});
$('school-filter').addEventListener('change',event=>{state.school=event.target.value;filterChanged();});
$('cluster-toggle').addEventListener('change',event=>{state.cluster=event.target.checked;renderMap();savePrefs();});
$('keep-map-view').addEventListener('change',event=>{state.keepMapView=event.target.checked;if(state.keepMapView)map?.stop();savePrefs();});
$('fit-map').addEventListener('click',()=>{if(map&&visibleGardens().length)map.fitBounds(visibleGardens().map(g=>[g.lat,g.lng]),{padding:[35,35],maxZoom:14,animate:motion()});});
for(const id of ['time-metric','time-bin','include-qualified'])$(id).addEventListener('change',()=>{state.metric=$('time-metric').value;state.bin=Number($('time-bin').value);state.qualified=$('include-qualified').checked;state.bucket=null;showList();renderAll();});
$('app').addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.garden){showDetail(Number(button.dataset.garden));$('back').focus({preventScroll:true});}
  else if(button.dataset.photo!==undefined&&selected){const g=byNumber.get(selected),i=Number(button.dataset.photo);$('main-photo').src=g.photos[i];$('main-photo').alt=`${g.name}，圖片 ${i+1}`;$('detail').querySelectorAll('.thumb').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));}
  else if(button.dataset.step){navigate(Number(button.dataset.step));}
  else if(button.id==='back'){showList();renderList();const target=document.querySelector(`${state.view==='sort'?'#sort-table':'#list'} [data-garden="${cursor}"]`);target?.focus({preventScroll:true});scrollOnPhone(target);}
  else if(button.id==='toggle-filters'){const open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));catalogueHeader.classList.toggle('filters-open',open);}
  else if(button.dataset.view){switchView(button.dataset.view);}
  else if(button.dataset.style){state.style=button.dataset.style;filterChanged();}
  else if(button.dataset.school){state.school=button.dataset.school;filterChanged();}
  else if(button.dataset.sort){state.direction=state.sort===button.dataset.sort&&state.direction==='asc'?'desc':'asc';state.sort=button.dataset.sort;filterChanged();}
  else if(button.dataset.bucket!==undefined){const start=Number(button.dataset.bucket);state.bucket=state.bucket?.start===start?null:{start,end:start+state.bin-1};showList();renderAll();scrollOnPhone($('list'));}
  else if(button.hasAttribute('data-clear-bucket')){state.bucket=null;showList();renderAll();}
});
document.addEventListener('keydown',event=>{
  if(!['ArrowUp','ArrowDown'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(event.target.closest('input:not([type="checkbox"]),select,textarea,[contenteditable="true"],#resizer'))return;
  event.preventDefault();event.stopPropagation();navigate(event.key==='ArrowDown'?1:-1);
},true);
window.addEventListener('hashchange',syncHash);
// The splitter supports dragging and keyboard resizing; mobile uses the stacked layout.
const splitter=$('resizer');
function setWidth(width,persist=false){
  const max=Math.max(300,Math.min(800,innerWidth*.7)),value=Math.round(Math.max(300,Math.min(max,width)));
  document.documentElement.style.setProperty('--sidebar-width',`${value}px`);splitter.setAttribute('aria-valuenow',value);splitter.setAttribute('aria-valuemax',Math.round(max));
  if(persist){prefs.width=value;savePrefs();}
}
setWidth(Number(prefs.width)||480);
splitter.addEventListener('pointerdown',event=>{if(event.button!==0)return;splitter.setPointerCapture(event.pointerId);document.body.classList.add('resizing');event.preventDefault();});
splitter.addEventListener('pointermove',event=>{if(splitter.hasPointerCapture(event.pointerId))setWidth(innerWidth-event.clientX);});
function endResize(event){if(splitter.hasPointerCapture(event.pointerId))splitter.releasePointerCapture(event.pointerId);document.body.classList.remove('resizing');setWidth($('side').getBoundingClientRect().width,true);}
splitter.addEventListener('pointerup',endResize);splitter.addEventListener('pointercancel',endResize);
splitter.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;event.preventDefault();setWidth(event.key==='Home'?480:$('side').getBoundingClientRect().width+(event.key==='ArrowLeft'?24:-24),true);});
window.addEventListener('resize',()=>setWidth(Number(prefs.width)||480));
(async()=>{
  try{
    const response=await fetch('gardens.json');if(!response.ok)throw new Error(`HTTP ${response.status}`);
    gardens=await response.json();byNumber=new Map(gardens.map(g=>[g.n,g]));$('total').textContent=gardens.length;
    const schools=[...new Map(gardens.map(g=>[g.affiliation.schoolId,g.affiliation])).values()];
    $('school-filter').innerHTML='<option value="all">全部宗派與場所</option>'+schools.sort((a,b)=>a.school.localeCompare(b.school,'zh-Hant')).map(s=>`<option value="${s.schoolId}">${esc(s.school)}</option>`).join('');
    if(!schools.some(s=>s.schoolId===state.school))state.school='all';
    const styles=['全部',...new Set(gardens.flatMap(g=>g.style.split('・')))];$('chips').innerHTML=styles.map(s=>`<button class="chip" data-style="${esc(s)}" aria-pressed="${s==='全部'}">${esc(s)}</button>`).join('');
    syncControls();switchView(state.view,false);
    try{setupMap();}catch(error){console.error(error);map=null;$('map-note').textContent='地圖暫時無法載入；其他視圖仍可使用。';}
    renderAll();syncHash();
  }catch(error){console.error(error);$('count').textContent='資料載入失敗';$('list').innerHTML='<p class="error">資料暫時無法載入。請確認網路連線，然後重新整理。</p>';}
})();
