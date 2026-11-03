import {STORAGE_KEY,RATINGS,RATING_LABELS,emptyProgress,createRound,recordAttempt,finishRound,roundStats,progressStats,schedule,intervalLabel,guessMatches,validateProgress,selectPlaces} from './repetition.mjs';
import {normalizeQuery,videoLink} from '../catalogue-model.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,label)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
const date=(time,full=false)=>new Intl.DateTimeFormat('zh-TW',{month:'short',day:'numeric',...(full?{year:'numeric',hour:'2-digit',minute:'2-digit'}:{hour:'2-digit',minute:'2-digit'})}).format(time);
let data=emptyProgress(),places=[],byId=new Map(),view='home',revealed=false,guess='',photoReady=false,photoFailed=false,currentPhoto=null,cardStarted=0,lastRoundId=null,placeQuery='',historyLimit=20,importData=null,storageBlocked=false;
function notice(message,error=false){$('notice').hidden=!message;$('notice').textContent=message;$('notice').classList.toggle('error',error);}
function load(){
  try{const raw=localStorage.getItem(STORAGE_KEY);if(raw)data=validateProgress(JSON.parse(raw));}
  catch{storageBlocked=true;notice('無法讀取已存的練習紀錄。為保留原始資料，暫停覆寫；可先匯出資料，再匯入有效備份。',true);}
}
function save(){
  if(storageBlocked)return;
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));}
  catch{notice('瀏覽器未能儲存這次進度。請匯出備份，避免關閉頁面後遺失紀錄。',true);}
}
function saveDraft(){if(data.active&&view==='card'){data.active.draft={index:data.active.index,guess,revealed};save();}}
function header(){document.body.dataset.practiceView=view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',view===b.dataset.view?'page':'false'));}
function statsMarkup(){
  const s=progressStats(places,data.cards);
  return `<div class="stats" aria-label="練習進度"><div class="stat"><strong>${s.due}</strong><span>已到期，待複習</span></div><div class="stat"><strong>${s.new}</strong><span>尚未練習</span></div><div class="stat"><strong>${s.seen}</strong><span>已練習的地點</span></div><div class="stat"><strong>${data.rounds.filter(r=>r.status==='completed').length}</strong><span>完整練習輪數</span></div></div>`;
}
function sourceCounts(){return {video:places.reduce((n,g)=>n+g.photos.length,0),external:places.reduce((n,g)=>n+g.externalPhotos.length,0),covered:places.filter(g=>g.externalPhotos.length).length};}
function renderHome(){
  header();const s=data.settings,c=sourceCounts(),active=data.active,stats=active?roundStats(active):null;
  const schools=[...new Map(places.map(g=>[g.affiliation.schoolId,g.affiliation.school])).entries()];
  $('main').innerHTML=`<section class="hero"><div><p class="eyebrow">KYOTO · A PRACTICE OF SEEING</p><h1>讓風景，<br>留在記憶裡。</h1><p class="lead">看一張照片，回想庭園或寺院的名字。<br>翻開答案，讀一次假名；讓下一次相遇，剛好落在快要忘記之前。</p></div><div class="preview-photos" aria-hidden="true"><img src="../photos/011-2.jpg" alt=""><img src="../photos/054-1.jpg" alt=""></div></section>
  ${statsMarkup()}
  ${active?`<section class="resume"><div><strong>還有一輪，等你繼續。</strong><p class="subtle">${date(active.startedAt,true)} 開始 · 已完成 ${stats.answered} / ${active.target} 個地點</p></div><button class="primary" id="resume">繼續練習 →</button></section><button class="text-button" id="end-round">結束這輪並保存已答紀錄</button>`:`<form id="setup" class="practice-setup"><div class="setup-fields"><label>本輪題數<select id="round-size">${[5,10,20,30,100].map(n=>`<option value="${n}" ${s.size===n?'selected':''}>${n===100?'全部':n+' 個地點'}</option>`).join('')}</select></label><label>練習方式<select id="round-mode"><option value="due-new" ${s.mode==='due-new'?'selected':''}>到期優先，再學新卡</option><option value="due" ${s.mode==='due'?'selected':''}>只複習已到期</option><option value="all" ${s.mode==='all'?'selected':''}>全部隨機練習</option></select></label><label>照片來源<select id="round-source"><option value="mixed" ${s.source==='mixed'?'selected':''}>混合兩種照片</option><option value="video" ${s.source==='video'?'selected':''}>原始影片截圖</option><option value="external" ${s.source==='external'?'selected':''} ${c.external?'':'disabled'}>額外實景照片</option></select></label><label>宗派／場所<select id="round-school"><option value="all">所有地點</option>${schools.map(([id,name])=>`<option value="${id}" ${s.school===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label></div><div class="setup-action"><p class="subtle">${c.video} 張影片截圖 · ${c.external} 張額外照片，涵蓋 ${c.covered} 個地點。<br>同一地點的不同照片，共用一份記憶進度。</p><button class="primary" id="start" ${storageBlocked?'disabled':''}>開始這一輪 →</button><p id="available-count" class="subtle small"></p></div></form>`}
  <div class="how-it-works"><span><b>01</b> 看照片，先回想</span><span><b>02</b> 翻答案，讀假名</span><span><b>03</b> 按熟悉程度安排下次複習</span></div>`;
  if(!active)updateAvailable();
}
function readSettings(){return {size:Number($('round-size').value),mode:$('round-mode').value,source:$('round-source').value,school:$('round-school').value};}
function updateAvailable(){
  const s=readSettings(),available=selectPlaces(places,data.cards,s).length;
  $('available-count').textContent=available?`這一輪將練習 ${available} 個地點。${s.mode==='all'?'提前練習也會更新下次複習時間。':''}`:'目前沒有符合條件的到期卡片。可選「到期優先，再學新卡」或「全部隨機」。';
  $('start').disabled=!available||storageBlocked;
}
function currentItem(){return data.active?.queue[data.active.index];}
function choosePhoto(place,item){
  if(item.requestedSource==='external'&&place.externalPhotos.length){const p=place.externalPhotos[item.photoIndex%place.externalPhotos.length];return {...p,src:`../${p.path}`,source:'external'};}
  return {src:`../${place.photos[item.photoIndex%place.photos.length]}`,source:'video'};
}
function enterCard(){
  if(!data.active)return show('home');
  const draft=data.active.draft;
  revealed=draft?.index===data.active.index&&draft.revealed===true;guess=draft?.index===data.active.index?draft.guess:'';
  cardStarted=Date.now();view='card';renderCard();window.scrollTo({top:0,behavior:'instant'});
}
function renderCard(){
  header();const r=data.active,item=currentItem(),g=byId.get(item?.placeId);
  if(!g){notice('這張卡片的地點已不在目錄中。可略過，繼續這一輪。');$('main').innerHTML='<button id="skip" class="secondary">略過這題</button>';return;}
  const s=roundStats(r);currentPhoto=choosePhoto(g,item);photoReady=false;photoFailed=false;
  $('main').innerHTML=`<div class="round-top"><div><h1>第 ${r.index+1} / ${r.queue.length} 次回想 ${item.repeat?'· 再練一次':''}</h1><p class="subtle">已完成 ${s.answered} / ${r.target} 個地點 · ${s.repeats} 次重練</p></div><div class="round-controls"><button class="text-button" id="pause">暫停，稍後繼續</button><button class="text-button" id="end-round">結束這輪</button></div></div><progress value="${r.index}" max="${r.queue.length}" aria-label="本輪已作答次數"></progress>
  <div class="study-grid"><section aria-label="待辨識照片"><div class="picture-shell"><img id="question-photo" src="${esc(currentPhoto.src)}" alt="待辨識的京都庭園或寺院照片"><div id="photo-error" class="picture-message" hidden><p>這張照片暫時無法載入。</p><button class="secondary" id="fallback">使用影片照片</button></div></div><div class="photo-credit" id="photo-credit"></div><div class="photo-tools"><span>${item.repeat?'換個角度，再回想一次。':'先觀察石組、建築與植栽。'}</span><button class="text-button" id="another-photo">換一張照片</button><button class="text-button" id="skip">略過</button></div></section><section class="study-answer" id="answer-panel" aria-label="回想與答案"></section></div>`;
  renderAnswer();renderCredit();
  const img=$('question-photo');
  img.onload=()=>{photoReady=true;if($('reveal'))$('reveal').disabled=false;};
  img.onerror=()=>{photoFailed=true;img.hidden=true;$('photo-error').hidden=false;};
  if(img.complete&&img.naturalWidth)img.onload();
}
function renderCredit(){
  const p=currentPhoto;
  $('photo-credit').innerHTML=p.source==='external'?`額外實景照片 · Wikimedia Commons<br>攝影：${esc(p.author)} · ${link(p.licenseUrl,p.license)} · ${link(p.sourceUrl,revealed?p.title.replace(/^File:/,''):'來源與授權 ↗')}`:'原始影片截圖 · 使用者提供的京都庭園影片圖鑑';
}
function renderAnswer(){
  document.body.dataset.revealed=String(revealed);
  const g=byId.get(currentItem().placeId);
  if(!revealed){
    $('answer-panel').innerHTML=`<p class="eyebrow">LOOK · RECALL</p>${currentItem().repeat?'<span class="retry-note">這是本輪稍早沒想起來的地方</span>':''}<h2>這是哪一座<br>庭園或寺院？</h2><p class="subtle">先在心裡說出名字，也可以寫下答案。<br>還不確定也沒關係，先試著回想。</p><form id="guess-form"><label for="guess" class="guess-label">你的答案（可留白）</label><input id="guess" type="text" placeholder="漢字、かな或羅馬拼音…" autocomplete="off" maxlength="200" value="${esc(guess)}"><button class="primary" id="reveal" ${photoReady?'':'disabled'}>翻開答案</button></form><p class="key-hint">Enter 或空白鍵翻面</p>`;
  }else{
    const match=guessMatches(guess,g),now=Date.now(),google=`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(g.mapsQuery+' 庭園')}`;
    $('answer-panel').innerHTML=`<p class="eyebrow">RECOGNIZE · REMEMBER</p><h2 class="answer-name" tabindex="-1" id="revealed-name">${esc(g.name)}</h2><p class="kana" lang="ja">${esc(g.kana||'讀音待補')}</p><div class="answer-meta"><span>${esc(g.affiliation.denomination||g.affiliation.school)}</span><span>${esc(g.style)}</span><span>創建／建造：${esc(g.history.built.date||'未確認')}</span></div>${guess?`<p class="guess-result">${match?'名字相符。':'你的答案：'+esc(guess)+'。'}請依回想的難度評分；漢字異體或別名可自行判斷。</p>`:''}<div class="answer-links">${link(`../#garden-${g.n}`,'查看圖鑑 ↗')}${link(g.mapsUrl,'Google Maps ↗')}${link(google,'Google 圖片 ↗')}${videoLink(g)?link(videoLink(g),'影片段落 ↗'):''}</div><p class="rating-title">這次有想起來嗎？</p><div class="ratings">${RATINGS.map((rating,i)=>{const next=schedule(data.cards[g.id],rating,now);return `<button data-rating="${rating}"><kbd>${i+1}</kbd><strong>${RATING_LABELS[rating]}</strong><small>${rating==='again'&&!currentItem().repeat?'本輪再練 · ':''}${intervalLabel(next,now)}後複習</small></button>`;}).join('')}</div><p class="key-hint">1–4 評分 · 評分後前往下一張</p>`;
  }
}
function reveal(){if(revealed||!photoReady)return;revealed=true;saveDraft();renderAnswer();renderCredit();$('revealed-name').focus({preventScroll:true});if(matchMedia('(max-width:650px)').matches)$('answer-panel').scrollIntoView({block:'start',behavior:'instant'});}
function grade(rating){
  if(!data.active||(rating!=='skip'&&(!revealed||!photoReady))||storageBlocked)return;
  const previousId=data.active.id;
  data=recordAttempt(data,{rating,guess,source:currentPhoto?.source??'video',elapsedMs:Date.now()-cardStarted});save();
  if(data.active){revealed=false;guess='';enterCard();}
  else {lastRoundId=previousId;show('summary');}
}
function attemptsMarkup(round){
  return `<ul class="attempt-list">${round.attempts.map(a=>{const g=byId.get(a.placeId);return `<li><span>${esc(g?.name??a.placeId)}${a.repeat?' <small>· 重練</small>':''}<small class="subtle"> · ${a.source==='external'?'實景照片':'影片截圖'}</small></span><span>${a.rating==='skip'?'略過':RATING_LABELS[a.rating]}${a.nextDueAt?`<small class="subtle"> · 下次 ${date(a.nextDueAt)}</small>`:''}</span></li>`;}).join('')}</ul>`;
}
function renderSummary(){
  header();const r=data.rounds.find(r=>r.id===lastRoundId)??data.rounds.at(-1);if(!r)return show('home');const s=roundStats(r);
  $('main').innerHTML=`<section class="completion"><p class="eyebrow">A ROUND TO REMEMBER</p><h1>${r.status==='completed'?'這一輪，留下一點熟悉。':'這一輪的進度，已經留下。'}</h1><p class="lead">${s.answered} 個地點 · ${s.attempts} 次回想 · ${s.repeats} 次重練。下次複習時間已依每次評分更新。</p><div class="stats"><div class="stat"><strong>${s.accuracy===null?'—':s.accuracy+'%'}</strong><span>首次回想成功率</span></div><div class="stat"><strong>${s.remembered}</strong><span>首次就記得</span></div><div class="stat"><strong>${s.again}</strong><span>沒想起來的次數</span></div><div class="stat"><strong>${Math.max(1,Math.round(s.durationMs/60_000))}</strong><span>分鐘練習</span></div></div><p class="subtle">成功率以每個地點第一次作答為準，計入「有點難」、「記得」與「很熟」；重練與略過不會提高這個數字。${s.skipped?` 本輪略過 ${s.skipped} 次，不更新該次排程。`:''}</p><div class="completion-actions"><button class="primary" data-view="home">安排下一輪 →</button><button class="secondary" data-view="progress">查看所有進度</button></div><h3>這一輪的每次回想</h3>${attemptsMarkup(r)}</section>`;
}
function renderProgress(){
  header();const history=[...data.rounds].reverse().slice(0,historyLimit);
  $('main').innerHTML=`<p class="eyebrow">YOUR MEMORY, OVER TIME</p><h1>每一次回想，都算數。</h1><p class="lead">照片可以換，對一個地方的熟悉會累積。下次到期時間與每輪紀錄都保存在這個瀏覽器。</p>${statsMarkup()}${data.active?`<section class="resume"><div><strong>有一輪尚未完成</strong><p class="subtle">已完成 ${roundStats(data.active).answered} / ${data.active.target} 個地點</p></div><button class="primary" id="resume">繼續這一輪 →</button></section>`:''}<h2>練習紀錄</h2><div class="round-history">${history.length?history.map(r=>{const s=roundStats(r);return `<details class="history-row"><summary><span>${date(r.startedAt,true)} <small>· ${r.status==='completed'?'完成':'提前結束'}</small></span><span>${s.answered} 個地點 · ${s.attempts} 次回想 · ${s.accuracy===null?'尚未評分':s.accuracy+'% 首次記得'}</span></summary>${attemptsMarkup(r)}</details>`;}).join(''):'<p class="subtle">完成或結束第一輪後，這裡會留下每次作答與下次複習時間。</p>'}</div>${data.rounds.length>history.length?'<button class="secondary" id="more-history">顯示更早的回合</button>':''}<div class="progress-heading"><h2>每個地方的熟悉程度</h2><label class="sr-only" for="progress-search">搜尋地點或假名</label><input id="progress-search" type="search" placeholder="搜尋地點、かな…" value="${esc(placeQuery)}"></div><div class="table-scroll" id="place-progress"></div>`;
  renderPlaceProgress();
}
function renderPlaceProgress(){
  const q=normalizeQuery(placeQuery),now=Date.now();
  const rows=places.filter(g=>normalizeQuery([g.name,g.kana,g.romaji].join(' ')).includes(q)).sort((a,b)=>{const ac=data.cards[a.id],bc=data.cards[b.id];return (ac?.dueAt??Infinity)-(bc?.dueAt??Infinity)||a.n-b.n;});
  $('place-progress').innerHTML=`<table><thead><tr><th>地點／讀音</th><th>狀態</th><th>複習次數</th><th>沒想起來</th><th>下次複習</th></tr></thead><tbody>${rows.map(g=>{const c=data.cards[g.id];return `<tr><td data-label="地點／讀音">${esc(g.name)}<small lang="ja">${esc(g.kana)}</small></td><td data-label="狀態" class="${c&&c.dueAt<=now?'due':''}">${!c?'新卡':c.dueAt<=now?'已到期':c.intervalDays===0?'學習中':c.streak>=3&&c.intervalDays>=7?'漸漸熟悉':'複習中'}</td><td data-label="複習次數">${c?.reviews??0}</td><td data-label="沒想起來">${c?.lapses??0}</td><td data-label="下次複習">${c?date(c.dueAt,true):'尚未安排'}</td></tr>`;}).join('')}</tbody></table>${rows.length?'':'<p class="empty">沒有符合搜尋的地點。</p>'}`;
}
function show(next){saveDraft();view=next;header();if(view==='progress')renderProgress();else if(view==='summary')renderSummary();else renderHome();window.scrollTo({top:0,behavior:'instant'});}
function endRound(){if(!data.active)return;lastRoundId=data.active.id;data=finishRound(data);save();show('summary');}
function exportProgress(){
  saveDraft();const raw=storageBlocked?localStorage.getItem(STORAGE_KEY):JSON.stringify(data,null,2);
  const url=URL.createObjectURL(new Blob([raw??''],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`kyoto-practice-${new Date().toLocaleDateString('sv-SE')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.dataset.view)show(b.dataset.view);
  else if(b.dataset.rating)grade(b.dataset.rating);
  else if(b.id==='resume')enterCard();
  else if(b.id==='pause')show('home');
  else if(b.id==='end-round')endRound();
  else if(b.id==='skip')grade('skip');
  else if(b.id==='another-photo'){currentItem().photoIndex++;saveDraft();save();renderCard();}
  else if(b.id==='fallback'){currentItem().requestedSource='video';currentItem().photoIndex++;save();renderCard();}
  else if(b.id==='more-history'){historyLimit+=20;renderProgress();}
  else if(b.id==='export')exportProgress();
  else if(b.id==='import-open')$('import').click();
  else if(b.id==='import-cancel'){$('import-dialog').close();importData=null;}
  else if(b.id==='import-confirm'&&importData){data=importData;importData=null;storageBlocked=false;save();$('import-dialog').close();notice('備份已匯入。');view='home';renderHome();}
});
document.addEventListener('submit',event=>{
  if(event.target.id==='guess-form'){event.preventDefault();reveal();}
  if(event.target.id==='setup'){
    event.preventDefault();if(data.active||storageBlocked)return;
    data.settings=readSettings();data.active=createRound(places,data.cards,data.settings);save();
    if(data.active)enterCard();else updateAvailable();
  }
});
document.addEventListener('input',event=>{
  if(event.target.id==='guess')guess=event.target.value;
  if(event.target.id==='progress-search'){placeQuery=event.target.value;renderPlaceProgress();}
});
document.addEventListener('change',event=>{if(event.target.closest('#setup')){data.settings=readSettings();save();updateAvailable();}});
document.addEventListener('keydown',event=>{
  if(view!=='card'||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.closest('input,select,textarea,dialog'))return;
  if(!revealed&&[' ','Enter'].includes(event.key)){event.preventDefault();reveal();}
  else if(revealed&&/^[1-4]$/.test(event.key)){event.preventDefault();grade(RATINGS[Number(event.key)-1]);}
});
$('import').addEventListener('change',async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{if(file.size>10_000_000)throw new Error('備份檔案過大。');importData=validateProgress(JSON.parse(await file.text()));$('import-description').textContent=`這份備份包含 ${Object.keys(importData.cards).length} 個地點的排程、${importData.rounds.length} 輪紀錄${importData.active?'，以及一輪未完成的練習':''}。`;$('import-dialog').showModal();}
  catch(error){importData=null;notice(error.message||'無法讀取這份備份。',true);}
});
window.addEventListener('pagehide',saveDraft);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveDraft();});
function refreshDue(){
  if(document.visibilityState!=='visible'||!places.length||!['home','progress'].includes(view))return;
  const stats=document.querySelector('.stats');if(stats)stats.outerHTML=statsMarkup();
  if(view==='home'&&!data.active&&$('setup'))updateAvailable();
  if(view==='progress')renderPlaceProgress();
}
setInterval(refreshDue,60_000);window.addEventListener('focus',refreshDue);
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY){storageBlocked=false;data=emptyProgress();load();view='home';renderHome();notice('另一個分頁更新了練習紀錄；已同步最新進度。');}});
(async()=>{
  load();
  try{
    const [catalogue,extra]=await Promise.all([fetch('../gardens.json').then(r=>{if(!r.ok)throw new Error();return r.json();}),fetch('../external-photos.json').then(r=>r.ok?r.json():{photos:[]}).catch(()=>({photos:[]}))]);
    places=catalogue.map(g=>({...g,externalPhotos:(extra.photos??[]).filter(p=>p.placeId===g.id)}));byId=new Map(places.map(g=>[g.id,g]));renderHome();
  }catch{notice('無法載入圖鑑，請確認網路連線後重新整理。',true);$('main').innerHTML='<p class="empty">重新整理後再試一次。</p>';}
})();
