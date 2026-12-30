// .build/render Web .build/periods.png 354 395 Tests/Periods.js
// Render.swift supplies a nonpersistent WebKit session, independent of the app.
const q = s => document.querySelector(s);
const dialog = q('#dialog');
const get = s => dialog.querySelector(s);
const all = s => [...dialog.querySelectorAll(s)];
const modes = () => all('.mdp-options button');
const parts = () => all('.mdp-periods button');
const active = group => group.filter(b => b.getAttribute('aria-pressed') === 'true');
const selected = () => get('.mdp-grid [aria-pressed=true]');
const due = () => q('.row').task.due;
const stored = () => JSON.parse(localStorage.getItem('mica-v1'));
const finish = () => document.getAnimations().forEach(a => {
  if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
});
const key = (target, key) => target.dispatchEvent(new KeyboardEvent('keydown', {
  key, bubbles:true, cancelable:true
}));
let checks = 0;
function check(ok, label) {
  if (!ok) throw Error(label);
  checks++;
}
function verifyMode(i) {
  finish();
  check(active(modes()).length === 1 && active(modes())[0] === modes()[i], 'Precision ' + i);
  check(dialog.offsetWidth === 296 && dialog.offsetHeight === 363, 'Fixed panel dimensions');
  const lens = get('.mdp-lens').getBoundingClientRect();
  const segment = modes()[i].getBoundingClientRect();
  check(Math.abs(lens.left - segment.left) < 1 && Math.abs(lens.width - 64) < 1,
    'Lens aligned with segment ' + i);
  check((get('.mdp-periods').offsetWidth > 0) === (i === 2), 'Period chooser visibility');
  const inputs = all('.mdp-time input');
  check(inputs.length === 2 && inputs.every(el => (el.offsetWidth > 0) === (i === 3)),
    'Only minute mode exposes the two spin buttons');
}
function chooseMode(i) {
  modes()[i].click();
  verifyMode(i);
}
function open(i) {
  q('.stamp').click();
  verifyMode(i);
}
function expectPart(i) {
  check(active(parts()).length === 1 && active(parts())[0] === parts()[i], 'Selected period ' + i);
}
function save(expected, label) {
  get('.mdp-accept').click();
  finish();
  check(q('#modal').hidden && due() === expected, 'Saved ' + expected);
  check(stored().tasks[0].due === expected, 'Persisted ' + expected);
  const stamp = q('.stamp');
  check([stamp.textContent, stamp.title].every(text =>
    text.includes(label) && !/@|\d{2}:\d{2}/.test(text)), 'Readable label without a clock');
}

const state = Mica.initial();
state.welcome = false;
state.tasks = [{id:'local:period',due:'2032-02-29T12:37',runs:[Mica.plain('准备作品集')]}];
window.boot(state);
open(3);
check(modes().map(b => b.textContent).join() === '月,日,时段,分钟', 'Four precision segments');
chooseMode(2);
check(parts().map(b => b.textContent).join() === '上午,下午,晚上', 'Three period labels');
expectPart(1);
for (const [command, i] of [['ArrowLeft',0],['End',2],['Home',0],['ArrowRight',1]]) {
  key(active(parts())[0], command);
  expectPart(i);
  check(document.activeElement === parts()[i], 'Keyboard focus after ' + command);
}
check(due() === '2032-02-29T12:37', 'Changes stay local before confirmation');
save('2032-02-29@afternoon', '下午');

window.boot(stored());
open(2);
expectPart(1);
check(selected().textContent === '29', 'Restored leap day');
key(selected(), 'ArrowRight');
check(selected().textContent === '1', 'Crossed month boundary');
expectPart(1);
parts()[2].click();
save('2032-03-01@evening', '晚上');
open(2);
expectPart(2);
parts()[0].click();
get('.mdp-prev').click();
get('.mdp-cancel').click();
finish();
check(due() === '2032-03-01@evening' && stored().tasks[0].due === due(),
  'Cancel restores period and date');

open(2);
for (const i of [0,1,3,2]) chooseMode(i);
parts()[0].click();
const quick = all('.mdp-quick > button');
check(quick.map(b => b.textContent).join() === '今天,明天', 'Day shortcuts remain available');
quick[0].click();
expectPart(0);
check(selected().getAttribute('aria-current') === 'date', 'Today shortcut');
const tomorrow = Mica.hkDate(1);
quick[1].click();
expectPart(0);
save(tomorrow + '@morning', '上午');
open(2);
expectPart(0);
get('.mdp-reset').click();
finish();
check(due() === '' && stored().tasks[0].due === '' && !/上午|下午|晚上/.test(q('.stamp').textContent),
  'Reset removes date and period');
open(1);
chooseMode(2);
parts()[1].click();
finish();
return {checks, result:'passed', width:dialog.offsetWidth, height:dialog.offsetHeight};
