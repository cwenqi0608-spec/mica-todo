// .build/render Web .build/palette.png 354 395 Tests/Palette.js
// Use the actual rendered button centers for all rows.
const q = s => document.querySelector(s);
const wheel = q('#wheel');
const button = id => wheel.querySelector('[data-key="' + id + '"]');
const selected = id => button(id).getAttribute('aria-pressed') === 'true';
const label = n => document.querySelectorAll('#rows .row .words')[n];
const record = () => localStorage.getItem('mica-v1');
const snapshot = () => JSON.parse(record());
const checks = [];
const check = (ok, name) => { if (!ok) throw Error(name); checks.push(name); };
const finish = () => document.getAnimations().forEach(a => {
  if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
});
const key = (target, name, metaKey = false) => target.dispatchEvent(new KeyboardEvent('keydown', {
  key:name, metaKey, bubbles:true, cancelable:true
}));
function select(el, start, end) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let index = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode, last = index + node.length;
    if (start >= index && start < last) range.setStart(node,start-index);
    if (end > index && end <= last) { range.setEnd(node,end-index); break; }
    index = last;
  }
  getSelection().removeAllRanges(); getSelection().addRange(range);
  el.dispatchEvent(new MouseEvent('mouseup', {button:0,bubbles:true}));
  finish();
  check(!wheel.hidden && !q('.palette.echo') && !q('.panelEcho'), 'Palette opens without stale layers');
  const r = wheel.getBoundingClientRect();
  const date = el.closest('.row').querySelector('.stamp').getBoundingClientRect();
  const sel=range.getBoundingClientRect(),cx=(sel.left+sel.right)/2;
  check(r.bottom<sel.top && r.left<=cx && cx<=r.right,'Fan sits above selected text');
  check(el.closest('.row').querySelector('.stamp').classList.contains('paletteOverlap')||date.bottom<=r.top || r.bottom<=date.top || date.right<=r.left || r.right<=date.left, 'No partially covered timestamp');
  check(r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, 'Palette in bounds');
}
function pointer(type, id, pointerId = 4) {
  const target = id ? button(id) : wheel;
  const r = target.getBoundingClientRect();
  const point = id ? [r.left + r.width/2, r.top + r.height/2] : [r.left - 52, r.top - 60];
  const receiver = type === 'pointerdown' ? target : wheel;
  receiver.dispatchEvent(new PointerEvent(type, {
    pointerId, pointerType:'mouse', button:0, bubbles:true, cancelable:true,
    buttons:type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
    clientX:point[0],clientY:point[1]
  }));
}
const down = id => pointer('pointerdown',id);
const move = id => pointer('pointermove',id);
const up = id => pointer('pointerup',id);
const reset = () => key(document,'Escape');
const clean = el => !el.classList.contains('trying') && !el.classList.contains('tryBold') && !wheel.classList.contains('scrubbing');

const state = Mica.initial();
state.welcome = false;
state.tasks = [
  {id:'local:a',due:'2028-01-01',runs:[Mica.plain('准备面试提纲')]},
  {id:'local:b',due:'2028-01-02',runs:[Mica.plain('提交','red'),Mica.plain('作品集'),Mica.plain(' PDF','blue',true)]},
  {id:'local:c',due:'2028-01-03',runs:[Mica.plain('整理会议笔记')]},
  {id:'local:d',due:'2028-01-04',runs:[Mica.plain('发出本周总结')]}
];
window.boot(state);
finish();
select(label(0),2,4);
check(!wheel.classList.contains('below') && selected('black'),'First row opens above selection');
const saved = record();
check(wheel.offsetWidth<=130 && wheel.offsetHeight<=50,'Compact dimensions');
check(getComputedStyle(label(1).closest('.row')).filter==='none','Other tasks remain legible');
const redBox=button('red').getBoundingClientRect();
wheel.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,buttons:0,clientX:redBox.left+14,clientY:redBox.top+16}));
check(label(0).classList.contains('trying') && record()===saved,'Hover without press previews text');
wheel.dispatchEvent(new PointerEvent('pointerleave'));
check(clean(label(0)) && record()===saved,'Leaving after preview restores text');
down('black'); move('red');
check(wheel.classList.contains('scrubbing') && label(0).classList.contains('trying'),'Drag enters preview');
const firstTint = label(0).style.getPropertyValue('--try-ink');
move('blue');
check(firstTint && label(0).style.getPropertyValue('--try-ink') !== firstTint,'Preview follows scrub');
check(!label(0).querySelector('.blue,.red') && record() === saved,'No write during scrub');
up('blue');
check(label(0).querySelector('.blue')?.textContent === '面试' && selected('blue'),'Release changes only selected text');
check(clean(label(0)) && getSelection().toString() === '面试','Selection survives commit');
check(snapshot().tasks[0].runs[1].ink === 'blue','Committed color persists');
const beforeCancel = record();
down('blue'); move('red'); move(null);
check(!label(0).classList.contains('trying'),'Crossing outside clears preview');
up(null);
check(clean(label(0)) && selected('blue') && record() === beforeCancel,'Outside release cancels');
// A second device must not interrupt the active drag, and the enlarged
// button target must not reach past the outside of the palette.
down('blue'); move('black');
pointer('pointercancel','black',17);
pointer('lostpointercapture','black',17);
check(wheel.classList.contains('scrubbing') && label(0).classList.contains('trying'),
  'Unrelated pointer cancellation is ignored');
const edge = wheel.getBoundingClientRect(), first = button('black').getBoundingClientRect();
wheel.dispatchEvent(new PointerEvent('pointerup', {
  pointerId:4, pointerType:'mouse', bubbles:true, cancelable:true, button:0, buttons:0,
  clientX:edge.left - 5, clientY:first.top + first.height/2
}));
check(clean(label(0)) && selected('blue') && record() === beforeCancel, 'Outside by 5px still cancels');
down('blue'); move('bold');
check(label(0).classList.contains('tryBold'),'Preview bold');
pointer('pointercancel','bold');
check(clean(label(0)) && !selected('bold') && record() === beforeCancel,'Pointer cancellation does not commit');
down('blue'); move('bold'); up('bold');
check(label(0).querySelector('.blue.bold')?.textContent === '面试' && selected('bold'),'Scrub to bold');
down('bold'); up('bold');
button('bold').dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));
check(!selected('bold') && !label(0).querySelector('.bold'),'Physical click toggles exactly once');
key(document,'b',true);
check(selected('bold'),'Command-B toggles bold');
down('bold'); move('red'); reset(); up('red');
check(wheel.hidden && clean(label(0)) && !label(0).querySelector('.red'),'Escape aborts gesture');
select(label(1),1,4);
check(!wheel.classList.contains('below'),'Middle row opens above');
check(!selected('blue') && !selected('red') && !selected('black'),'Mixed ink has no false selection');
down('black'); move('blue'); move('red'); up('red');
check(label(1).querySelector('.red').textContent === '提交作品','Cross-span recoloring merges runs');
check(label(1).querySelector('.blue.bold').textContent === ' PDF','Unselected suffix preserved');
button('red').focus({preventScroll:true}); key(button('red'),'ArrowRight');
check(document.activeElement === button('blue'),'Keyboard navigates palette');
button('blue').click();
check(label(1).querySelector('.blue:not(.bold)')?.textContent === '交作品','Keyboard or accessibility activation');
reset();
q('.ops button').click();
finish();
select(q('.editing .words'),2,4);
down('blue'); move('black'); up('black');
check(!q('.editing .blue') && snapshot().tasks[0].runs[1].ink === 'blue','Draft formatting stays local');
reset(); q('.cancel').click();
check(label(0).querySelector('.blue.bold')?.textContent === '面试','Cancel restores saved formatting');
q('.ops button').click(); q('.del').click();
check(snapshot().tasks.length === 3,'Delete');
q('#toast button').click();
check(snapshot().tasks.length === 4 && label(0).querySelector('.blue.bold')?.textContent === '面试','Undo preserves style');
window.boot(snapshot());
finish();
check(label(0).querySelector('.blue.bold')?.textContent === '面试','Reload retains saved formatting');
select(label(2),2,4);
return {checks:checks.length, result:'passed', saved:snapshot().tasks.length};
