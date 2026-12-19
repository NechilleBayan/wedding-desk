'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fold = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
let state, page, selected, openTable, pending, busy=false, seq=0;
let attendance='All guests', group='', table='', side='';
const linkKey=new URLSearchParams(location.hash.slice(1)).get('desk');
if(linkKey){
  sessionStorage.setItem('wedding-desk-key',linkKey);
  history.replaceState(null,'',location.pathname+location.search+'#reception');
}
async function api(url,data){
  const headers=data===undefined?{}:{'Content-Type':'application/json'};
  const key=sessionStorage.getItem('wedding-desk-key');
  if(key)headers['X-Wedding-Access']=key;
  const response=await fetch('https://sheena-carrel-wedding-desk.kiraricontentstudio.chatgpt.site/api/'+url,{method:data===undefined?'GET':'POST',headers,credentials:'omit',redirect:'error',body:JSON.stringify(data)});
  const body=await response.json();
  if(!response.ok){
    throw Error(body.error || 'The wedding desk is unavailable.');
  }
  return body;
}
async function refresh(){
  const request=++seq, fresh=await api('state');
  if(request!==seq) return;
  $('notice').textContent='';
  if(JSON.stringify(fresh)===JSON.stringify(state)) return;
  const layoutChanged=JSON.stringify(state?.tables)!==JSON.stringify(fresh.tables);
  state=fresh; labels=tableNumbers();
  if(state.role==='public'){
    $('desk').hidden=true;
    $('startup').hidden=true;
    $('publicPlan').hidden=false;
    $('publicTitle').textContent=state.provisional?'Provisional seating':'Reception seating';
    $('publicTables').innerHTML=state.tables.map(t=>
      '<button class="card tablebtn" data-act="table" aria-haspopup="dialog" data-id="'+esc(t.label)+'"><strong>'+esc(labels.get(t.label))+'</strong>'+t.assigned+' of '+t.capacity+' assigned</button>'
    ).join('');
    return;
  }
  $('publicPlan').hidden=true;
  if($('floorPlan').open){if(layoutChanged)drawMap();displayPlan(openTable);}
  $('startup').hidden=true; $('desk').hidden=false;
  if(!page) navigate(currentPage()); else render();
}
let stage='Reception';
function currentPage(){
  const pages=state.role==='usher'?['Seating','Directory']:['Reception','Ceremony','Directory','Seating'];
  return pages.find(name=>location.hash==='#'+name.toLowerCase()) || pages[0];
}
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#desk='))location.reload();
  else if(state && state.role!=='public' && currentPage()!==page) navigate(currentPage());
});
function navigate(to){
  if(to==='Reception'||to==='Ceremony') stage=to;
  if($('floorPlan').open) $('floorPlan').close();
  document.title=to+' · Sheena & Carrel';
  page=to; selected=openTable=pending=null; attendance='All guests'; group=table=side='';
  $('search').value=''; render(); $('search').focus();
}
function resetSearch(){
  selected=pending=null; $('search').value=''; render(); $('search').focus();
}
// Preserve round numbers, then number specialty tables in seating-file order.
function tableNumbers(){
  const labels=new Map(), used=new Set();
  for(const {label} of state.tables){
    if(/^(VIP Table |Couple)/i.test(label)){
      labels.set(label,label);
      continue;
    }
    const match=/^(?:Round|Table) (\d+)$/i.exec(label);
    if(match && !used.has(Number(match[1]))){
      used.add(Number(match[1])); labels.set(label,'Table '+Number(match[1]));
    }
  }
  let next=Math.max(0,...used)+1;
  for(const {label} of state.tables) if(!labels.has(label)) labels.set(label,'Table '+next++);
  return labels;
}
let labels=new Map();
function tableButton(label){
  if(!label)return '<span class="assignment">Table pending</span>';
  return '<button class="assignment" aria-haspopup="dialog" data-act="table" data-id="'+esc(label)+'">'+esc(labels.get(label))+'</button>';
}
function displayPlan(label){
  const t=state.tables.find(t=>t.label===label);
  if(!t){$('floorPlan').close();return;}
  openTable=label;
  for(const b of $('planMap').querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.id===label));
  $('planTable').textContent=labels.get(label);
  if(state.role==='public'){
    $('planDetails').textContent=t.assigned+' of '+t.capacity+' assigned';
    $('planGuests').replaceChildren();
    return;
  }
  $('planDetails').textContent=[state.provisional?'Provisional seating':'Seating',t.group||t.label,t.members.length+' of '+t.capacity+' assigned'].filter(Boolean).join(' · ');
  $('planGuests').innerHTML=t.members.map(m=>'<li>'+esc(m.name)+'</li>').join('');
}
function drawMap(){
  $('planMap').innerHTML=state.tables.map(t=>{
    const shape=/couple/i.test(t.label)?'couple':/VIP/i.test(t.label)?'long':'round';
    const curve=shape==='long'?'<svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true"><path d="M2 17 Q50 -8 100 12 T198 12 V63 Q150 88 100 68 T2 68 Z"/></svg>':'';
    return `<button class="plan-seat ${shape}" data-act="table" data-id="${esc(t.label)}">${curve}<span>${esc(labels.get(t.label))}</span></button>`;
  }).join('');
}
const clock = a => new Date(a).toLocaleTimeString('en-PH',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'});
function arrivalFor(guest){
  return stage==='Ceremony'?guest.ceremony:guest.arrival;
}
const companions=g=>state.guests.filter(x=>x.hostId===g.id).sort((a,b)=>a.slot-b.slot);
let draft;
function partyForm(g){
  const people=[g,...companions(g)];
  if(!draft||draft.id!==g.id||draft.stage!==stage){
    draft={id:g.id,stage,before:people.map(x=>({id:x.id,time:arrivalFor(x)||null})),present:people.map(x=>!!arrivalFor(x))};
    draft.present[0]=true;
  }
  const count=draft.present.filter(Boolean).length;
  const diff=draft.present.some((v,i)=>v!==!!draft.before[i].time);
  return '<fieldset class="party"><legend>'+people.length+' reserved seats · Select everyone present</legend>'+
    people.map((x,i)=>'<label><input type="checkbox" data-slot="'+i+'" '+(draft.present[i]?'checked ':'')+(busy?'disabled':'')+'>'+esc(i?'Plus-one '+i:g.name)+(arrivalFor(x)?' · '+clock(arrivalFor(x)):'')+'</label>').join('')+
    '</fieldset><div class="actions">'+(diff?action((draft.before.some(x=>x.time)?'Save attendance · ':'Check in ')+count+(count===1?' guest':' guests'),'party',g.id,true):'')+action('Next guest','next')+'</div>'+(pending?'<p role="alert">'+esc(pending.error)+'</p>':'');
}
$('selection').onchange=e=>{
  if(!draft||e.target.dataset.slot===undefined)return;
  const i=Number(e.target.dataset.slot);
  draft.present[i]=e.target.checked;
  if(i&&e.target.checked)draft.present[0]=true;
  if(!i&&!e.target.checked)draft.present.fill(false);
  render();
  $('selection').querySelectorAll('input')[i]?.focus();
};
function info(g){
  const extra=companions(g);
  const time=arrivalFor(g);
  const status=time?'Checked in · '+clock(time):'Awaiting arrival';
  return `<div class="identity"><div class="name">${esc(g.name)}${extra.length?' <strong class="vip">+'+extra.length+'</strong>':''}</div>
    <div class="meta">${g.vip?'<strong class="vip">VIP</strong> ':''}${g.side==='Bride'?'Sheena':'Carrel'}’s side · ${g.vip?'':esc(g.grp)+' · '}#${g.number}</div></div>
    <div class="status ${time?'arrived':''}">${status}${extra.length?' · '+[g,...extra].filter(arrivalFor).length+' of '+(1+extra.length)+' present':''}</div>
    ${page==='Ceremony'?'':tableButton(g.table)}`;
}
function action(label,act,id='',primary=false){
  return '<button data-act="'+act+'" data-id="'+esc(id)+'" '+(primary?'class="primary" ':'')+(busy?'disabled':'')+'>'+esc(label)+'</button>';
}
function options(label, id, values, current){
  return '<label>'+label+'<select id="'+id+'">'+(id==='stage'?'':'<option value="">All '+label.toLowerCase()+'s</option>')+values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(id==='table'?(labels.get(v)||v):v)+'</option>').join('')+'</select></label>';
}
function render(){
  const guests=state.guests, arrived=guests.filter(arrivalFor).length;
  const usher=state.role==='usher', seating=page==='Seating', directory=page==='Directory';
  document.querySelectorAll('[data-page]').forEach(b=>{
    b.hidden=usher && ['Reception','Ceremony'].includes(b.dataset.page);
    b.setAttribute('aria-current',b.dataset.page===page?'page':'false');
  });
  $('manage').hidden=usher || !directory;
  const checkin=!directory && !seating;
  $('desk').dataset.page=page;
  $('title').textContent=seating?(state.provisional?'Provisional seating':'Seating directory'):directory?'Guest directory':page+' check-in';
  $('role').textContent=state.provisional && !seating && page!=='Ceremony'?'Provisional seating':'';
  $('summary').textContent=seating?state.tables.length+' tables · '+state.tables.reduce((n,t)=>n+t.members.length,0)+' assigned':arrived+' of '+guests.length+' checked in';
  $('progress').hidden=seating;
  $('progress').max=guests.length||1;
  $('progress').value=arrived;
  $('searchLabel').textContent=seating?'Find a guest’s table':'Find a guest';
  const filters=['All guests','Awaiting arrival','Checked in'];
  $('filters').innerHTML=seating?'':'<div class="pills">'+filters.map((v,i)=>'<button data-filter="'+v+'" aria-pressed="'+(v===attendance)+'">'+v+' · '+[guests.length,guests.length-arrived,arrived][i]+'</button>').join('')+'</div>';
  if(directory) $('filters').insertAdjacentHTML('beforeend','<div class="selects">'+options('Event','stage',['Ceremony','Reception'],stage)+options('Side','side',['Sheena','Carrel'],side)+options('Group','group',Array.from(new Set(guests.map(g=>g.grp))).sort(),group)+options('Table','table',['Table pending',...state.tables.map(t=>t.label)],table)+'</div>');
  $('issues').textContent=state.issues.join(' • ') || 'All seating assignments match the roster. No capacity issues.';
  const choice=guests.find(g=>g.id===selected);
  $('selection').innerHTML=choice && checkin&&companions(choice).length?info(choice)+partyForm(choice):choice && checkin?info(choice)+'<div class="actions">'+(pending?action('Retry','retry',choice.id,true):arrivalFor(choice)?action('Undo','undo',choice.id):action('Check in','check',choice.id,true))+action('Next guest','next')+'</div>'+ (pending?'<p role="alert">'+esc(pending.error)+'</p>':''):'';
  const q=fold($('search').value);
  if(seating) return renderTables(q);
  const results=guests.filter(g=>!g.plus && fold(g.name).includes(q) && (!side||g.side===(side==='Sheena'?'Bride':'Groom')) && (!group||g.grp===group) && (!table||(g.table||'Table pending')===table) && (attendance===filters[0] || [g,...companions(g)].some(x=>Boolean(arrivalFor(x))===(attendance===filters[2])))).sort((a,b)=>a.name.localeCompare(b.name));
  $('list').innerHTML='<div class="sectionhead"><h2>'+(q?'Search results':'Guest list')+'</h2><span>'+results.length+' invitations</span></div>'+results.map(g=>'<article class="card row">'+info(g)+(checkin && g.id!==selected?companions(g).length?action('View party','view',g.id,true):action(arrivalFor(g)?'View arrival':'Check in',arrivalFor(g)?'view':'check',g.id,!arrivalFor(g)):'')+'</article>').join('')+(results.length?'':'<p class="empty">No guests match these filters.</p>');
}
function renderTables(q){
  const list=$('list'), html=[];
  if(q){
    for(const t of state.tables) for(const m of t.members.filter(m=>!state.guests.find(g=>g.id===m.id)?.plus && fold(m.name).includes(q))){
      html.push('<article class="card"><b>'+esc(m.name)+'</b><br>'+tableButton(t.label)+'</article>');
    }
    for(const g of state.guests.filter(g=>!g.table && fold(g.name).includes(q))) html.push('<article class="card">'+info(g)+'</article>');
    list.innerHTML=html.join('')||'<p class="empty">No matching guests.</p>'; return;
  }
  list.innerHTML='<div class="sectionhead"><h2>Table directory</h2></div><div class="tablegrid">'+state.tables.map(t=>'<button class="card tablebtn" aria-haspopup="dialog" data-act="table" data-id="'+esc(t.label)+'"><strong>'+esc(labels.get(t.label))+'</strong><span>'+t.members.length+' of '+t.capacity+' assigned</span><div class="meta">'+esc(t.group)+'</div></button>').join('')+'</div>';
}
async function save(op,id,arrival,eventName=stage.toLowerCase()){
  if(busy) return;
  selected=id; pending=null; busy=true; render();
  try{await api(op,{id,arrival,stage:eventName}); await refresh();}
  catch(e){pending={op,id,arrival,eventName,error:e.message};}
  finally{busy=false;if(state)render();}
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button'); if(!b||busy)return;
  if(b.dataset.page){location.hash=b.dataset.page.toLowerCase();return navigate(b.dataset.page);}
  if(b.dataset.filter){attendance=b.dataset.filter;render();return;}
  const {act,id}=b.dataset;
  if(act==='next')return resetSearch();
  if(act==='table'){
    if(!$('floorPlan').open){drawMap();displayPlan(id);$('floorPlan').showModal();}
    else displayPlan(id);
    return;
  }
  if(act==='party'&&draft){
    busy=true;pending=null;render();
    try{
      await api('check',{id,stage:stage.toLowerCase(),party:draft});
      draft=null;
      await refresh();
      if(!arrivalFor(state.guests.find(x=>x.id===id)))selected=null;
    }catch(err){draft=null;pending={error:err.message};await refresh().catch(()=>{});}
    finally{busy=false;render();}
    return;
  }
  if(act==='view'){draft=null;selected=id;pending=null;render();$('selection').scrollIntoView({block:'nearest'});return;}
  if(act==='retry'&&pending)return save(pending.op,pending.id,pending.arrival,pending.eventName);
  if(act==='check'||act==='undo'){
    await save(act,id,arrivalFor(state.guests.find(g=>g.id===id)));
    $('selection').scrollIntoView({block:'nearest'});
  }
});
$('filters').onchange=e=>{if(e.target.id==='side')side=e.target.value;else if(e.target.id==='stage')stage=e.target.value;else if(e.target.id==='group')group=e.target.value;else table=e.target.value;render();};
$('search').oninput=()=>{selected=pending=openTable=null;render();};
$('import').onclick=async()=>{const f=$('upload').files[0];if(!f){$('importStatus').textContent='Choose the guest tab CSV first.';return;}
  try{await api('import',{csv:await f.text()});await refresh();$('importStatus').textContent='Roster refreshed · '+state.guests.length+' expected.';}catch(e){$('importStatus').textContent=e.message;}
};
function reloadDesk(){
  refresh().catch(()=>{ $(state?'notice':'startup').textContent='Connection interrupted. Reconnecting…'; });
}
reloadDesk();
setInterval(()=>{if(!busy)reloadDesk();},2000);
