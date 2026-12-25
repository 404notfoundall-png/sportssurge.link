(function(){
'use strict';
const API_URL='/api/schedule';
const CACHE_KEY='ss_link_cache_v1';
const WATCH_PAGE = 'https://fmsports.universaltokenforall.st/watch/watch.html';
const SITE_ORIGIN='https://sportssurge.link';
const SPORTS=[{key:'all',label:'All Sports',icon:'🏆'},{key:'nfl',label:'NFL',icon:'🏈'},{key:'cfb',label:'NCAAF',icon:'🏟️'},{key:'nba',label:'NBA',icon:'🏀'},{key:'nhl',label:'NHL',icon:'🏒'},{key:'mlb',label:'MLB',icon:'⚾'},{key:'soccer',label:'Soccer',icon:'⚽'},{key:'fight',label:'Fight',icon:'🥊'},{key:'motor',label:'F1 & Racing',icon:'🏎️'}];
const state={events:[],days:[],selectedDay:null,sport:'all',query:'',liveOnly:false,loaded:false,fetching:false};
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function cleanUrl(u){const s=String(u||'').trim();if(!s)return '';if(s.indexOf('//')===0)return 'https:'+s;if(s.indexOf('http://')===0)return 'https://'+s.slice(7);return s;}
function initials(n){const p=String(n||'').trim().split(/\s+/).filter(Boolean);return p.length?p.slice(0,2).map(x=>x.charAt(0)).join('').toUpperCase():'?';}
function normaliseApi(payload){
let groups=[];if(Array.isArray(payload&&payload.groups))groups=payload.groups;else if(Array.isArray(payload&&payload.events))groups=[{events:payload.events}];else if(Array.isArray(payload))groups=[{events:payload}];
const out=[],seen={};
groups.forEach((group,gi)=>{
const events=Array.isArray(group&&group.events)?group.events:[];
events.forEach((e,ei)=>{
const id=String((e&&(e.id||e.eventId))||('event-'+gi+'-'+ei));if(seen[id])return;seen[id]=true;
const away=(e&&(e.away||e.awayTeam||e.teamOne))||'',home=(e&&(e.home||e.homeTeam||e.teamTwo))||'';
const title=(e&&(e.title||e.name))||[away,home].filter(Boolean).join(' at ')||'Live Event';
const startsAt=(e&&(e.startsAt||e.startTime||e.dateTime||e.date))||'',startMs=startsAt?Date.parse(startsAt):0;
const sources=Array.isArray(e&&e.sources)?e.sources.map(s=>({name:(s&&s.name)||'Stream',url:cleanUrl(s&&s.url),isPrimary:!!(s&&s.isPrimary)})):[];
out.push({raw:e||{},id,away,home,title,startsAt,startMs:isNaN(startMs)?0:startMs,startDate:(!isNaN(startMs)&&startMs)?new Date(startMs):null,status:String((e&&e.status)||''),league:(e&&e.league)||(group&&(group.league||group.label))||(e&&e.category)||(group&&group.category)||'Sports',category:(e&&e.category)||(group&&group.category)||'',leagueIcon:cleanUrl((e&&e.leagueIcon)||(group&&group.leagueIcon)||''),awayBadge:cleanUrl((e&&(e.awayBadge||e.teamOneLogo))||''),homeBadge:cleanUrl((e&&(e.homeBadge||e.teamTwoLogo))||''),embedBase:cleanUrl((e&&e.embedBase)||''),sources,viewers:Number((e&&e.viewers)||0),order:gi*10000+ei});
});});return out;
}
function sportOf(e){
const s=((e.category||'')+' '+(e.league||'')+' '+(e.title||'')).toLowerCase();
if(/\bnfl\b/.test(s))return 'nfl';if(/(college football|ncaaf|\bcfb\b)/.test(s))return 'cfb';
if(/(\bnba\b|wnba|basketball|ncaab)/.test(s))return 'nba';if(/(\bnhl\b|hockey)/.test(s))return 'nhl';
if(/(\bmlb\b|baseball|world series)/.test(s))return 'mlb';if(/(ufc|mma|boxing|fight|combat)/.test(s))return 'fight';
if(/(formula|f1|motogp|nascar|indycar|racing|grand prix)/.test(s))return 'motor';
if(/(soccer|football|uefa|fifa|premier league|la liga|serie a|bundesliga|ligue 1|mls|champions league|europa|conference league|copa|eredivisie)/.test(s))return 'soccer';
return 'other';
}
function isLiveEvent(e){
const st=String(e.status||'').toLowerCase();
if(/(postponed|cancel|susp)/.test(st))return false;
if(/(live|in[ -]?progress|halftime|half-time|1st|2nd|3rd|4th|q[1-4]|ot)/.test(st))return true;
if(/(final|ended|full[ -]?time|ft\b)/.test(st))return false;
if(!e.startMs)return false;const now=Date.now();return now>=e.startMs-300000&&now<=e.startMs+10800000;
}
function statusOf(e){
const st=String(e.status||'').toLowerCase();
if(/postponed/.test(st))return{cls:'',text:'Postponed',isLive:false};
if(/cancel/.test(st))return{cls:'',text:'Cancelled',isLive:false};
if(isLiveEvent(e))return{cls:'live',text:'Live',isLive:true};
if(/(final|ended|full[ -]?time)/.test(st))return{cls:'final',text:'Final',isLive:false};
if(!e.startMs)return{cls:'',text:'Scheduled',isLive:false};
const now=Date.now(),diff=e.startMs-now;
if(diff<=0&&now<=e.startMs+10800000)return{cls:'live',text:'Live',isLive:true};
if(diff<=0)return{cls:'final',text:'Ended',isLive:false};
if(diff<3600000)return{cls:'soon',text:'In '+Math.max(1,Math.round(diff/60000))+'m',isLive:false};
if(diff<86400000)return{cls:'',text:'In '+Math.round(diff/3600000)+'h',isLive:false};
return{cls:'',text:'Scheduled',isLive:false};
}
const pad=n=>String(n).padStart(2,'0');
const dayKeyOf=e=>e.startDate?e.startDate.getFullYear()+'-'+pad(e.startDate.getMonth()+1)+'-'+pad(e.startDate.getDate()):'';
const dayKeyFromDate=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
function dayLabel(k){
if(!k)return 'TBD';const today=dayKeyFromDate(new Date()),y=new Date(),t=new Date();y.setDate(y.getDate()-1);t.setDate(t.getDate()+1);
if(k===today)return 'Today';if(k===dayKeyFromDate(y))return 'Yesterday';if(k===dayKeyFromDate(t))return 'Tomorrow';
const d=new Date(k+'T12:00:00');return isNaN(d.getTime())?k:d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
}
const formatTime=e=>e.startDate?e.startDate.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'TBD';
const formatFullDate=e=>e.startDate?e.startDate.toLocaleString([],{weekday:'short',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'Time not listed';
function badgeHtml(name,url){return url?'<span class="team-badge"><img src="'+esc(url)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'"></span>':'<span class="team-badge"><span class="badge-fallback">'+esc(initials(name))+'</span></span>';}
function gameRowHtml(e){
const st=statusOf(e),href=WATCH_PAGE+'?id='+encodeURIComponent(e.id),away=e.away||'Away Team',home=e.home||'Home Team';
return '<article class="game-row'+(st.isLive?' is-live':'')+'"><div class="game-time"><strong>'+esc(formatTime(e))+'</strong><span>'+esc(dayLabel(dayKeyOf(e)))+'</span></div><div class="game-teams"><span class="team">'+badgeHtml(away,e.awayBadge)+'<span class="team-name">'+esc(away)+'</span></span><span class="at-sign">@</span><span class="team">'+badgeHtml(home,e.homeBadge)+'<span class="team-name">'+esc(home)+'</span></span></div><div class="game-side"><span class="status-badge '+st.cls+'">'+esc(st.text)+'</span><a class="watch-btn" href="'+esc(href)+'">Watch</a></div></article>';
}
function eventMatchesSport(e,s){if(s==='all')return true;if(s==='live')return isLiveEvent(e);return sportOf(e)===s;}
function eventMatchesQuery(e,q){if(!q)return true;return [e.title,e.away,e.home,e.league,e.category].join(' ').toLowerCase().indexOf(q)!==-1;}
const dayEvents=()=>state.events.filter(e=>dayKeyOf(e)===state.selectedDay);
function selectedEvents(){const q=state.query.trim().toLowerCase();return dayEvents().filter(e=>eventMatchesSport(e,state.sport)&&(!state.liveOnly||isLiveEvent(e))&&eventMatchesQuery(e,q));}
function ensureSelectedDay(){
const days=[];state.events.forEach(e=>{const d=dayKeyOf(e);if(d&&days.indexOf(d)===-1)days.push(d);});days.sort();
const today=dayKeyFromDate(new Date());
if(!state.selectedDay||days.indexOf(state.selectedDay)===-1)state.selectedDay=days.indexOf(today)!==-1?today:(days[0]||today);
state.days=days.indexOf(today)===-1?days.concat(today).sort():days.slice();
}
function renderDays(){const s=$('#daySelect');if(!s)return;const days=(state.days&&state.days.length)?state.days:[dayKeyFromDate(new Date())];s.innerHTML=days.map(d=>'<option value="'+esc(d)+'"'+(d===state.selectedDay?' selected':'')+'>'+esc(dayLabel(d))+'</option>').join('');}
function renderTiles(){
const box=$('#sportGrid');if(!box)return;const list=dayEvents();
box.innerHTML=SPORTS.map(sp=>{
const count=list.filter(e=>eventMatchesSport(e,sp.key)).length,live=list.filter(e=>eventMatchesSport(e,sp.key)&&isLiveEvent(e)).length;
return '<button type="button" class="sport-tile'+(state.sport===sp.key?' is-active':'')+'" data-sport="'+esc(sp.key)+'"><span class="tile-icon">'+esc(sp.icon)+'</span><span class="tile-copy"><b>'+esc(sp.label)+'</b><small>'+count+' game'+(count===1?'':'s')+(live?' · '+live+' live':'')+'</small></span></button>';
}).join('');
}
function renderBoard(){
const box=$('#scheduleList'),countEl=$('#resultCount');if(!box)return;const list=selectedEvents();
if(countEl)countEl.textContent=list.length?list.length+' event'+(list.length===1?'':'s')+' on '+dayLabel(state.selectedDay):'No events match these filters';
if(!list.length){box.innerHTML='<div class="empty-state"><strong>No matches found</strong>Try another day, clear the search or choose a different sport.</div>';return;}
const groups=[],map={};
list.forEach(e=>{const k=e.league||'Sports';if(!map[k]){map[k]={league:k,icon:e.leagueIcon||'',events:[]};groups.push(map[k]);}map[k].events.push(e);});
groups.sort((a,b)=>{const al=a.events.some(isLiveEvent)?1:0,bl=b.events.some(isLiveEvent)?1:0;if(al!==bl)return bl-al;return Math.min(...a.events.map(e=>e.startMs||0))-Math.min(...b.events.map(e=>e.startMs||0));});
box.innerHTML=groups.map(g=>{
const events=g.events.slice().sort((a,b)=>(isLiveEvent(a)?0:1)-(isLiveEvent(b)?0:1)||((a.startMs||0)-(b.startMs||0)));
const liveCount=events.filter(isLiveEvent).length;
return '<section class="league-block"><header class="league-head">'+(g.icon?'<img src="'+esc(g.icon)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'')+'<h3>'+esc(g.league)+'</h3><span class="league-count">'+events.length+' event'+(events.length===1?'':'s')+(liveCount?' · '+liveCount+' live':'')+'</span></header>'+events.map(gameRowHtml).join('')+'</section>';
}).join('');
}
function updateHeader(){
const pill=$('#livePill'),list=dayEvents(),live=list.filter(isLiveEvent).length;
if(pill)pill.textContent=live?live+' Live':list.length+' Matches';
const hg=$('#heroGames'),hl=$('#heroLive'),hs=$('#heroSports');
if(hg)hg.textContent=String(list.length);if(hl)hl.textContent=String(live);
if(hs){const sp={};list.forEach(e=>sp[sportOf(e)]=true);hs.textContent=String(Object.keys(sp).length||0);}
}
function renderAll(){
if(!$('#scheduleList'))return;ensureSelectedDay();renderDays();renderTiles();renderBoard();updateHeader();
$$('.nav-link[data-nav-sport]').forEach(l=>{const k=l.getAttribute('data-nav-sport');l.classList.toggle('is-active',(k===state.sport&&!state.liveOnly)||(k==='live'&&state.liveOnly));});
}
function readCache(){try{const raw=localStorage.getItem(CACHE_KEY);if(!raw)return null;const p=JSON.parse(raw);return p&&p.data?p:null;}catch(e){return null;}}
function writeCache(payload){try{localStorage.setItem(CACHE_KEY,JSON.stringify({ts:Date.now(),data:payload}));}catch(e){}}
async function fetchSchedule(){const res=await fetch(API_URL+'?t='+Date.now(),{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);return await res.json();}
async function loadHome(force){
const box=$('#scheduleList');if(!box||state.fetching)return;
if(!state.loaded){const c=readCache();if(c&&c.data){state.events=normaliseApi(c.data);state.loaded=true;renderAll();}}
state.fetching=true;
try{const payload=await fetchSchedule();writeCache(payload);state.events=normaliseApi(payload);state.loaded=true;renderAll();}
catch(err){if(!state.loaded)box.innerHTML='<div class="empty-state"><strong>Could not load the schedule</strong>The schedule API is slow or not responding right now. Please press Refresh in a moment.</div>';}
finally{state.fetching=false;}
}
function bindHomeEvents(){
const search=$('#searchInput'),day=$('#daySelect'),live=$('#liveToggle'),refresh=$('#refreshBtn'),sports=$('#sportGrid');
if(search)search.addEventListener('input',e=>{state.query=e.target.value||'';renderBoard();});
if(day)day.addEventListener('change',e=>{state.selectedDay=e.target.value;renderTiles();renderBoard();updateHeader();});
if(live)live.addEventListener('change',e=>{state.liveOnly=!!e.target.checked;renderTiles();renderBoard();updateHeader();});
if(sports)sports.addEventListener('click',e=>{const t=e.target.closest('[data-sport]');if(!t)return;state.sport=t.getAttribute('data-sport');renderTiles();renderBoard();updateHeader();});
if(refresh)refresh.addEventListener('click',async()=>{refresh.classList.add('is-loading');await loadHome(true);refresh.classList.remove('is-loading');});
}
function readInitialFilters(){
const p=new URLSearchParams(window.location.search),sport=p.get('sport')||p.get('filter')||'all';let q=(p.get('q')||'').trim();const live=p.get('live'),lowQ=q.toLowerCase();
if(lowQ){
if(lowQ.includes('nfl')||lowQ.includes('nflbite')||lowQ.includes('nflsurge')||lowQ.includes('football')||lowQ.includes('nfllive')){state.sport='nfl';q='';}
else if(lowQ.includes('nba')||lowQ.includes('nbabite')||lowQ.includes('nbasurge')){state.sport='nba';q='';}
else if(lowQ.includes('soccer')||lowQ.includes('soccersurge')){state.sport='soccer';q='';}
else if(lowQ.includes('nhl')){state.sport='nhl';q='';}
else if(lowQ.includes('ufc')||lowQ.includes('mma')||lowQ.includes('box')){state.sport='fight';q='';}
else if(lowQ.includes('live')){state.liveOnly=true;state.sport='all';q='';}
else if(lowQ.includes('surge')||lowQ.includes('sportssurge')||lowQ.includes('reddit')||lowQ.includes('sportsstreaming')||lowQ.includes('streameast')||lowQ.includes('methstreams')||lowQ.includes('crackstreams')||lowQ.includes('buffstreams')||lowQ.includes('totlasportek')){state.sport='all';q='';}
}
if(sport==='live'){state.liveOnly=true;state.sport='all';}else if(!q&&SPORTS.some(s=>s.key===sport))state.sport=sport;
if(live==='1')state.liveOnly=true;state.query=q;
const si=$('#searchInput'),lt=$('#liveToggle');if(si)si.value=q;if(lt)lt.checked=state.liveOnly;
}
async function initHomePage(){if(!$('#scheduleList'))return;readInitialFilters();bindHomeEvents();await loadHome(false);setInterval(()=>loadHome(false),60000);}
let currentSourceUrl='',watchEvent=null;
function watchTeamBadge(n,u,sz){return u?'<img src="'+esc(u)+'" alt="" onerror="this.style.display=\'none\'">':'<span class="badge-fallback" style="font-size:'+(sz==='large'?'13px':'9px')+'">'+esc(initials(n))+'</span>';}
function watchTeamHtml(n,b,side){return '<span class="watch-team">'+watchTeamBadge(n,b,'small')+'<span>'+esc(n||side+' team')+'</span></span>';}
function renderWatchSources(e){
const list=$('#watchSources'),frame=$('#watchFrame'),ph=$('#watchPlaceholder'),ext=$('#watchExternalBtn');if(!list||!frame||!ph)return;
let sources=(e.sources||[]).filter(s=>s.url);if(!sources.length&&e.embedBase)sources=[{name:'Primary stream',url:e.embedBase,isPrimary:true}];
if(!sources.length){currentSourceUrl='';frame.src='about:blank';ph.hidden=false;ph.innerHTML='<b>No stream source listed</b><span>This event is on the schedule, but a player source has not been added yet.</span>';if(ext)ext.style.display='none';list.innerHTML='<span class="source-note">No stream source available yet.</span>';return;}
let primaryIndex=0;sources.forEach((s,i)=>{if(s.isPrimary)primaryIndex=i;});
function selectSource(idx){const src=sources[idx];if(!src)return;currentSourceUrl=src.url;ph.hidden=true;frame.src=src.url;frame.title=e.title+' stream';if(ext){ext.href=src.url;ext.style.display='inline-flex';}$$('.source-tab',list).forEach((b,i)=>b.classList.toggle('is-active',i===idx));}
list.innerHTML=sources.map((s,i)=>'<button type="button" class="source-tab'+(i===primaryIndex?' is-active':'')+'" data-source-index="'+i+'">'+esc(s.name||('Stream '+(i+1)))+'</button>').join('');
list.addEventListener('click',ev=>{const b=ev.target.closest('[data-source-index]');if(!b)return;selectSource(Number(b.getAttribute('data-source-index')));});
selectSource(primaryIndex);
}
function recordFor(e,side){const raw=e.raw||{},keys=side==='home'?['homeRecord','homeTeamRecord','home_record']:['awayRecord','awayTeamRecord','away_record'];for(let i=0;i<keys.length;i++)if(raw[keys[i]])return raw[keys[i]];return '';}
function formFor(e,side){const v=(e.raw||{})[side==='home'?'homeForm':'awayForm'];return Array.isArray(v)?v:[];}
function teamCard(e,side){
const name=side==='home'?(e.home||'Home Team'):(e.away||'Away Team'),badge=side==='home'?e.homeBadge:e.awayBadge,rec=recordFor(e,side),form=formFor(e,side),meta=[];
if(rec)meta.push('<span>'+esc(rec)+'</span>');if(form.length)meta.push('<span>Form: '+esc(form.join(' · '))+'</span>');if(!meta.length)meta.push('<span>Record not included in this feed</span>');
return '<article class="team-card"><div class="team-card-top"><span class="team-card-badge">'+watchTeamBadge(name,badge,'large')+'</span><div><span class="side-tag">'+(side==='home'?'Home':'Away')+'</span><h3>'+esc(name)+'</h3></div></div><div class="team-meta">'+meta.join('')+'</div></article>';
}
function venueObject(e){const raw=e.raw||{};if(raw.venue&&typeof raw.venue==='object')return raw.venue;return{name:raw.venue||raw.stadium||'',roof:raw.roof||'',surface:raw.surface||'',city:raw.city||raw.location||''};}
function renderWatchInfo(e){
const info=$('#gameInfoGrid'),facts=$('#matchFacts'),teams=$('#teamCards');
if(info){const sources=(e.sources||[]).filter(s=>s.url),rows=[['Kick-off',formatFullDate(e)],['League',e.league||'Sports'],['Event ID',e.id],['Status',statusOf(e).text],['Stream sources',sources.length?sources.length+' available':'Not listed yet'],['Venue',venueObject(e).name||'Not listed']];info.innerHTML=rows.map(r=>'<div class="info-item"><span>'+esc(r[0])+'</span><strong>'+esc(r[1])+'</strong></div>').join('');}
if(facts){const v=venueObject(e),sn=(e.sources||[]).map(s=>s.name).filter(Boolean).join(', '),items=[['Stadium',v.name||'Not listed'],['Roof',v.roof||'Not listed'],['Surface',v.surface||'Not listed'],['Broadcast / sources',sn||'Not listed']];facts.innerHTML=items.map(r=>'<div class="fact"><span>'+esc(r[0])+'</span><strong>'+esc(r[1])+'</strong></div>').join('');}
if(teams)teams.innerHTML=teamCard(e,'away')+teamCard(e,'home');
}
function renderLeaders(e){
const box=$('#leadersGrid');if(!box)return;const raw=e.raw||{},leaders=raw.leaders||raw.statLeaders||(raw.stats&&raw.stats.leaders);
if(Array.isArray(leaders)&&leaders.length){box.innerHTML=leaders.slice(0,6).map(it=>'<div class="leader-card"><span>'+esc(it.label||it.category||it.stat||'Leader')+'</span><strong>'+esc(it.name||it.player||it.athlete||'—')+'</strong><small>'+esc(it.value||it.displayValue||it.statLine||'')+'</small></div>').join('');return;}
box.innerHTML='<div class="info-empty"><strong>Player-level leaders are not available</strong>This schedule feed provides fixtures, team names and stream sources. Passing, rushing, receiving or scoring leaders are not included for every event.</div>';
}
function renderRelated(e,events){
const box=$('#watchRelated');if(!box)return;const cd=dayKeyOf(e);let list=events.filter(it=>it.id!==e.id&&dayKeyOf(it)===cd);if(!list.length)list=events.filter(it=>it.id!==e.id);list=list.slice(0,10);
if(!list.length){box.innerHTML='<div class="empty-state"><strong>No related matches</strong>Check the full schedule for more events.</div>';return;}
box.innerHTML=list.map(it=>'<a class="related-item" href="'+esc(WATCH_PAGE+'?id='+encodeURIComponent(it.id))+'">'+badgeHtml(it.away,it.awayBadge)+'<span class="related-name">'+esc(it.away||'Away')+' vs '+esc(it.home||'Home')+'</span><span class="related-time">'+esc(formatTime(it))+'</span><span class="related-watch">Watch</span></a>').join('');
}
function dynamicArticleHtml(e){
const st=statusOf(e),sport=sportOf(e),league=e.league||'Sports',away=e.away||'Away Team',home=e.home||'Home Team',title=away+' vs '+home;
const sportLine={nfl:'Viewers searching SportSurge, NFLSurge, nflbite or footballstreams can use this page to verify kick-off time, inspect stream sources and browse related football fixtures.',cfb:'College football followers can compare this game against the rest of the NCAAF board on SportSurge and choose an alternate source if needed.',nba:'Basketball fans searching SportSurge, NBASurge, nbabite or nbastreams can jump from this matchup to the next tip-off using the live board.',nhl:'NHL fans can check local puck-drop timing and switch to another hockey game on today’s schedule.',mlb:'Baseball viewers can return to the schedule for more MLB fixtures and active stream links.',soccer:'SoccerSurge, Soccerstreams and Soccer100 searches often land on pages like this; use the sport tiles and Day selector to explore more fixtures.',fight:'UFCStreams, BoxingStreams and MMAStreams cards often run late, so check local start time and alternate source tabs before the main event.',motor:'Motorsport sessions can begin early depending on timezone; compare practice, qualifying and race times on the daily board.',other:'Return to the SportSurge schedule to find more live and upcoming events from the same day.'}[sport]||'Return to the SportSurge schedule to find more live and upcoming events from the same day.';
const extra=sport==='nfl'?'SportSurge, NFLSurge, nflbite, footballstreams, nflbites, nfllive and Reddit NFL Streams searches are closely connected to this NFL fixture.':sport==='nba'?'SportSurge, NBASurge, nbabite, nbastreams, nbabites and Reddit NBA Streams searches are closely connected to this basketball matchup.':sport==='soccer'?'SoccerSurge, Soccerstreams, Soccer100, Crackstreams and Methstreams are popular searches for additional soccer coverage.':sport==='fight'?'UFCStreams, BoxingStreams, MMAStreams, boxing, ufcstreams and mmastreams are common searches for more fight cards.':'SportSurge, SoccerSurge, NBASurge, NFLSurge, Streameast, Crackstreams, Methstreams, Buffstreams and Totlasportek are common alternate searches.';
return '<h2>'+esc(title)+' — SportSurge Live Match Guide</h2><p><strong>'+esc(title)+'</strong> appears on the <strong>SportSurge Live &amp; Streameast Schedule</strong> under <strong>'+esc(league)+'</strong>. Current status is <strong>'+esc(st.text)+'</strong>, with local start time <strong>'+esc(formatFullDate(e))+'</strong>. '+esc(sportLine)+'</p><h3>How to watch '+esc(title)+' on SportSurge</h3><p>Choose any available stream source in the player above. If one mirror lags or does not load, switch to another source tab or press Open in new tab. The <strong>SportSurge</strong> board refreshes every 60 seconds so countdowns automatically switch to Live at start time.</p><h3>'+esc(league)+' schedule and related searches</h3><p>'+esc(extra)+' Head back to the main <a href="index.html"><strong>SportSurge Schedule</strong></a> to search by team, switch the day or filter another sport.</p>';
}
function renderWatchPage(e,events){
watchEvent=e;const title=(e.away||'Away')+' vs '+(e.home||'Home'),st=statusOf(e);
document.title=title+' — SportSurge | '+(e.league||'Sports');
const meta=document.querySelector('meta[name="description"]');if(meta)meta.setAttribute('content','Watch '+title+' on SportSurge. '+(e.league||'Sports')+' schedule, local start time, stream sources and match info.');
const canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.setAttribute('href',SITE_ORIGIN+'/watch.html?id='+encodeURIComponent(e.id));
const ln=$('#watchLeagueName'),li=$('#watchLeagueIcon'),wt=$('#watchTitle'),tm=$('#watchTeams'),sb=$('#watchStatusBadge'),ko=$('#watchKickoff');
if(ln)ln.textContent=e.league||'Sports';if(wt)wt.textContent=title;if(ko)ko.textContent='Kick-off: '+formatFullDate(e);
if(li){if(e.leagueIcon){li.src=e.leagueIcon;li.alt=e.league||'';li.hidden=false;}else li.hidden=true;}
if(tm)tm.innerHTML=watchTeamHtml(e.away||'Away Team',e.awayBadge,'away')+'<span class="watch-vs">vs</span>'+watchTeamHtml(e.home||'Home Team',e.homeBadge,'home');
if(sb){sb.className='status-badge '+st.cls;sb.textContent=st.text;}
renderWatchSources(e);renderWatchInfo(e);renderLeaders(e);renderRelated(e,events);
const dyn=$('#watchDynamicArticle');if(dyn)dyn.innerHTML=dynamicArticleHtml(e);
}
function watchError(msg){const box=$('#watchMainError');if(box){box.hidden=false;box.innerHTML='<div class="empty-state"><strong>'+esc(msg)+'</strong>Please return to the schedule or refresh the page.</div>';}}
async function loadWatch(){
const p=new URLSearchParams(window.location.search),id=p.get('id')||p.get('event')||'';
let payload=null;const cached=readCache();
if(cached&&cached.data){payload=cached.data;const events=normaliseApi(payload);let ev=events.find(e=>String(e.id)===String(id))||events.find(isLiveEvent)||events[0];if(ev)renderWatchPage(ev,events);}
try{const fresh=await fetchSchedule();writeCache(fresh);payload=fresh;const events=normaliseApi(payload);if(!events.length){if(!cached)watchError('No events found');return;}let ev=events.find(e=>String(e.id)===String(id))||events.find(isLiveEvent)||events[0];renderWatchPage(ev,events);}
catch(err){if(!payload)watchError('Could not load this match');}
}
function bindWatchEvents(){const r=$('#watchReloadBtn');if(r)r.addEventListener('click',()=>{const f=$('#watchFrame');if(!f||!currentSourceUrl)return;f.src='about:blank';setTimeout(()=>{f.src=currentSourceUrl;},80);});}
async function initWatchPage(){if(!$('#watchPage'))return;bindWatchEvents();await loadWatch();}
function initCommon(){
const y=$('#year');if(y)y.textContent=String(new Date().getFullYear());
document.addEventListener('click',e=>{const b=e.target.closest('[data-close-ad]');if(!b)return;const ad=b.closest('[data-ad]');if(ad)ad.classList.add('ad-block-hidden');const fl=b.closest('.ad-floating');if(fl){fl.classList.add('is-hidden');document.body.classList.add('has-ad-closed');}});
}
function boot(){initCommon();initHomePage();initWatchPage();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
