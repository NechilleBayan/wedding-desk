'use strict';
const deskUrl='https://sheena-carrel-wedding-desk.kiraricontentstudio.chatgpt.site/';
const fragment=new URLSearchParams(location.hash.slice(1));
if(fragment.has('desk')){
  location.replace(deskUrl+'?view=checkin'+location.hash);
}
const tables=[
  {
    "label": "Couple’s table",
    "capacity": 2,
    "assigned": 2
  },
  {
    "label": "VIP Table 1",
    "capacity": 18,
    "assigned": 16
  },
  {
    "label": "VIP Table 2",
    "capacity": 18,
    "assigned": 16
  },
  {
    "label": "Table 3",
    "capacity": 10,
    "assigned": 10
  },
  {
    "label": "Table 4",
    "capacity": 10,
    "assigned": 8
  },
  {
    "label": "Table 5",
    "capacity": 10,
    "assigned": 8
  },
  {
    "label": "Table 6",
    "capacity": 10,
    "assigned": 9
  },
  {
    "label": "Table 7",
    "capacity": 10,
    "assigned": 9
  },
  {
    "label": "Table 8",
    "capacity": 10,
    "assigned": 8
  },
  {
    "label": "Table 9",
    "capacity": 10,
    "assigned": 8
  },
  {
    "label": "Table 10",
    "capacity": 10,
    "assigned": 10
  },
  {
    "label": "Table 11",
    "capacity": 10,
    "assigned": 10
  }
];
const $=id=>document.getElementById(id);
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function drawMap(){
  $('planMap').innerHTML=tables.map(t=>{
    const shape=/couple/i.test(t.label)?'couple':/VIP/i.test(t.label)?'long':'round';
    const curve=shape==='long'?'<svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true"><path d="M2 17 Q50 -8 100 12 T198 12 V63 Q150 88 100 68 T2 68 Z"/></svg>':'';
    return `<button class="plan-seat ${shape}" data-act="table" data-id="${esc(t.label)}">${curve}<span>${esc(t.label)}</span></button>`;
  }).join('');
}

function showTable(label){
  const table=tables.find(item=>item.label===label);
  if(!table)return;
  for(const button of $('planMap').querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.id===label));
  }
  $('planTable').textContent=label;
  $('planDetails').textContent=table.assigned+' of '+table.capacity+' assigned';
  if(!$('floorPlan').open)$('floorPlan').showModal();
}
$('startup').hidden=true;
$('publicTables').innerHTML=tables.map(t=>
  '<button type="button" class="card tablebtn" aria-haspopup="dialog" data-id="'+esc(t.label)+'"><strong>'+esc(t.label)+'</strong>'+t.assigned+' of '+t.capacity+' assigned</button>'
).join('');
drawMap();
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-id]');
  if(button)showTable(button.dataset.id);
});
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#desk='))location.reload();
});
