// .build/render Web .build/date-motion.png 354 395 Tests/DateMotion.js
// The system WebKit harness has its own ephemeral store. Use a fixed leap year
// so the same gestures and keyboard checks work on any local calendar date.
const q = s => document.querySelector(s);
const dialog = q('#dialog');
const find = s => dialog.querySelector(s);
const click = s => find(s).click();
const checks = [];
function check(ok, label) {
  if (!ok) throw Error(label);
  checks.push(label);
}
const finish = () => document.getAnimations().forEach(a => {
  if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
});
const key = (el, value) => el.dispatchEvent(new KeyboardEvent('keydown', {
  key: value, bubbles: true, cancelable: true
}));
const mode = i => find('.mdp-options button:nth-child(' + (i+1) + ')');
const active = () => [0,1,2,3].find(i => mode(i).getAttribute('aria-pressed') === 'true');
const sizeOK = () => dialog.offsetWidth === 296 && dialog.offsetHeight === 363;
const rowDate = () => q('.row').task.due;
const focusDay = () => find('.mdp-grid [aria-pressed=true]');
const aligned = () => {
  const day = focusDay().getBoundingClientRect();
  const dot = find('.mdp-marker').getBoundingClientRect();
  return ['left','top','width','height'].every(k => Math.abs(day[k] - dot[k]) < 1.2);
};
const open = () => {
  q('.stamp').click();
  check(!q('.panelEcho') && !q('.palette.echo'), 'No stale overlay on reopen');
  finish();
};
function point(type, x, y = .5, id = 1) {
  const track = find('.mdp-options'), box = track.getBoundingClientRect();
  track.dispatchEvent(new PointerEvent(type, {
    pointerId:id, pointerType:'mouse', bubbles:true, cancelable:true, button:0,
    buttons:type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
    clientX:box.left + x*box.width, clientY:box.top + y*box.height
  }));
}

const state = Mica.initial();
state.welcome = false;
state.tasks = [{id:'local:calendar', due:'2028-02-29T12:01', runs:[Mica.plain('约定日期')]}];
window.boot(state);
open();
check(active() === 3 && focusDay().textContent === '29', 'Selected leap day');
check(sizeOK() && aligned(), 'Initial marker and size');
check(find('.mdp-lens').offsetWidth === 64, 'Lens width');
click('.mdp-accept');
check(rowDate() === '2028-02-29T12:01', 'Minute precision');

open();
dialog.style.transform = 'translateY(4px) scale(.78)';
point('pointerdown', .875);
point('pointermove', .375);
check(active() === 3 && rowDate() === '2028-02-29T12:01', 'Preview cannot write a task');
check(mode(1).classList.contains('mdp-lit'), 'Day preview in transformed dialog');
const lens = find('.mdp-lens');
const transform = new DOMMatrixReadOnly(getComputedStyle(lens).transform);
check(matchMedia('(prefers-reduced-motion: reduce)').matches ? transform.d === 1 : transform.d > 1,
  'Lens respects motion setting');
point('pointerup', .375);
check(active() === 1 && !find('.mdp-held'), 'Release snaps to day');
point('pointerdown', .375); point('pointermove', .1); point('pointercancel', .1);
check(active() === 1 && !find('.mdp-held'), 'Pointer cancellation');
point('pointerdown', .375); point('pointermove', .875); point('pointerup', .875, -2);
check(active() === 1, 'Release outside cancels');
point('pointerdown', .375); point('pointermove', .875);
key(mode(1),'Escape'); point('pointerup', .875);
check(!q('#modal').hidden && active() === 1, 'Escape during slide discards preview');
point('pointerdown', .375); point('pointermove', .625); point('pointerup', .625);
check(active() === 2 && find('.mdp-periods').offsetHeight > 0, 'Slide to period');
point('pointerdown', .625); point('pointermove', .125); point('pointerup', .125);
check(active() === 0 && find('.mdp-months'), 'Slide to month');
finish();
check(aligned(), 'Month marker in scaled sheet');
dialog.style.transform = '';
click('.mdp-cancel');
check(rowDate() === '2028-02-29T12:01', 'Cancel discards all changes');

open();
for (let i = 0; i < 20; i++) {
  mode(i % 4).click();
  check(sizeOK() && active() === i%4, 'Stable during rapid switching ' + i);
}
key(mode(1),'ArrowRight'); check(active() === 2, 'ArrowRight');
key(mode(2),'Home'); check(active() === 0, 'Home');
key(mode(0),'End'); check(active() === 3, 'End');
mode(1).click();
click('.mdp-next'); click('.mdp-prev');
key(focusDay(), 'ArrowRight');
finish();
check(aligned(), 'Page transition leaves marker centered');
click('.mdp-accept');
check(rowDate() === '2028-03-01', 'Leap-day keyboard navigation forward');
open();
key(focusDay(), 'ArrowLeft'); click('.mdp-accept');
check(rowDate() === '2028-02-29', 'Leap-day keyboard navigation backward');
open();
mode(3).click(); click('.mdp-grid button:nth-child(10)');
const fields = dialog.querySelectorAll('.mdp-time input');
fields[0].value = '23'; fields[1].value = '59';
key(fields[1], 'ArrowUp');
finish();
check(aligned(), 'Marker tracks nonadjacent selection');
key(fields[1], 'Enter');
check(rowDate() === '2028-02-10T23:00', 'Minute wrap and keyboard save');
open();
mode(0).click(); click('.mdp-accept');
check(rowDate() === '2028-02', 'Month without implicit day');
open(); click('.mdp-reset');
check(rowDate() === '', 'Remove time');
open(); mode(0).click(); click('.mdp-months button:nth-child(7)'); finish();
check(aligned() && sizeOK(), 'Final 12-month layout');
return {checks:checks.length, width:dialog.offsetWidth, height:dialog.offsetHeight, result:'passed'};
