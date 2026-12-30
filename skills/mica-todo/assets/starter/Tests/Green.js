// .build/render2 Web .build/green.png 354 395 Tests/Green.js
// Also run at 280 pt wide. Render.swift uses a nonpersistent WebKit store.
const q=s=>document.querySelector(s), wheel=q('#wheel');
const keys=['black','red','blue','green','bold'];
const button=k=>wheel.querySelector('[data-key="'+k+'"]');
const pressed=k=>button(k).getAttribute('aria-pressed')==='true';
const record=()=>localStorage.getItem('mica-v1');
const checks=[];
function check(ok,name){if(!ok)throw Error(name);checks.push(name)}
function finish(){
  for(const a of document.getAnimations())if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish();
}
function key(el,key){el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));finish()}
function select(el,start,end) {
  const range=new Range(), walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  let offset=0;
  while(walker.nextNode()){
    const node=walker.currentNode, last=offset+node.length;
    if(start>=offset&&start<last)range.setStart(node,start-offset);
    if(end>offset&&end<=last){range.setEnd(node,end-offset);break}
    offset=last;
  }
  getSelection().removeAllRanges();getSelection().addRange(range);
  el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));finish();
  const box=wheel.getBoundingClientRect(),sel=range.getBoundingClientRect(),x=sel.left+sel.width/2;
  check(!wheel.hidden&&box.top>=0&&box.bottom<sel.top&&box.left<=x&&box.right>=x,
    'Palette above and anchored to selection');
  check(box.left>=0&&box.right<=innerWidth,'Palette inside window');
}
function center(k){
  const r=button(k).getBoundingClientRect();
  return [r.left+r.width/2,r.top+r.height/2];
}
function pointer(type,k,held=false) {
  const [clientX,clientY]=k?center(k):[-20,-20];
  const receiver=type==='pointerdown'?document.elementFromPoint(clientX,clientY):wheel;
  receiver.dispatchEvent(new PointerEvent(type,{pointerId:3,pointerType:'mouse',button:0,
    buttons:held?1:0,bubbles:true,cancelable:true,clientX,clientY}));
}
function tap(k){pointer('pointerdown',k,true);pointer('pointerup',k);finish()}
const state=Mica.initial();
state.welcome=false;
state.tasks=[{id:'local:g',due:'2030-01-05',runs:[
  Mica.plain('确认','red'),Mica.plain('面试'),Mica.plain('时间','blue',true)
]}];
window.boot(state);finish();
select(q('.words'),1,5);
check([...wheel.querySelectorAll('[data-key]')].map(b=>b.dataset.key).join()===keys.join(),'Four inks and bold');
check(keys.every(k=>!pressed(k)),'Mixed selection has no incorrect active tool');
for(const k of keys){
  const [x,y]=center(k);
  // Probe the interior of each painted swatch and the corresponding gesture
  // sector, independently of any overlap between transparent bounding boxes.
  for(const [dx,dy] of [[0,0],[-5,0],[5,0],[0,-5],[0,5]]){
    const hits=document.elementsFromPoint(x+dx,y+dy).filter(el=>el.matches('#wheel button'));
    check(hits.length===1&&hits[0]===button(k),'Unique hit for '+k+' at '+dx+','+dy);
  }
}
const saved=record();
pointer('pointermove','green');
const words=q('.words'),ink=getComputedStyle(words).getPropertyValue('--green').trim();
check(ink&&getComputedStyle(words).getPropertyValue('--try-ink').trim()===ink&&
  words.classList.contains('trying')&&!words.classList.contains('tryBold'),'Hover previews green ink only');
pointer('pointerleave');
check(!words.classList.contains('trying')&&record()===saved,'Hover leaves saved text untouched');
pointer('pointerdown','blue',true);pointer('pointermove','green',true);
check(words.classList.contains('trying')&&record()===saved,'Drag previews without saving');
pointer('pointerup',null);
check(!q('.green')&&record()===saved&&!wheel.classList.contains('scrubbing'),'Release outside cancels');
pointer('pointerdown','blue',true);pointer('pointermove','green',true);pointer('pointerup','green');finish();
check(pressed('green')&&!pressed('bold')&&getSelection().toString()==='认面试时','Green drag keeps selection');
check(q('.words .green:not(.bold)')?.textContent==='认面试'&&q('.words .green.bold')?.textContent==='时',
  'Green preserves individual font weights');
check(q('.words .red')?.textContent==='确'&&q('.words .blue.bold')?.textContent==='间','Adjacent red and blue preserved');
const rgb=getComputedStyle(q('.words .green')).color.match(/[\d.]+/g).map(Number);
check(rgb[1]>rgb[0]&&rgb[1]>rgb[2],'Visible text has a green hue');
tap('bold');
check(pressed('green')&&pressed('bold')&&q('.words .green.bold')?.textContent==='认面试时','Bold combines with green');
button('blue').focus({preventScroll:true});
for(const [direction,k] of [['ArrowRight','green'],['ArrowRight','bold'],['ArrowRight','black'],
                           ['ArrowLeft','bold'],['ArrowLeft','green']]){
  key(document.activeElement,direction);
  check(document.activeElement===button(k),'Arrow navigation '+direction+' to '+k);
}
key(document,'Escape');
q('.ops button').click();finish();select(q('.editing .words'),1,5);
const beforeCancel=record();
tap('red');
check(record()===beforeCancel&&!q('.editing .green'),'Draft recoloring stays local');
key(document,'Escape');q('.cancel').click();finish();
check(q('.words .green.bold')?.textContent==='认面试时','Cancel restores green');
q('.ops button').click();finish();select(q('.editing .words'),0,1);
tap('green');key(document,'Escape');q('.send').click();finish();
const stored=JSON.parse(record());
check(stored.tasks[0].runs[0].ink==='green'&&stored.tasks[0].runs[1].ink==='green'&&
  stored.tasks[0].runs[1].bold,'Draft commit persists both green styles');
window.boot(stored);finish();
check(q('.words .green:not(.bold)')?.textContent==='确'&&q('.words .green.bold')?.textContent==='认面试时'&&
  q('.words .blue.bold')?.textContent==='间','Reload preserves green, blue and bold');
select(q('.words'),1,5);
check(pressed('green')&&pressed('bold'),'Reloaded green and bold are selected');
return {checks:checks.length,result:'passed',ink,width:innerWidth};
