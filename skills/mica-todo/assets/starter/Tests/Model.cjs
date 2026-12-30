const {initial,plain,words,style,trim,ordered,receive} = require('../Web/model');
const assert = require('node:assert/strict');
const runs = [plain('  约 '), plain('Mia','red'), plain(' 见面 🌿  ')];
const clean = trim(runs);
assert.equal(words(clean),'约 Mia 见面 🌿');
const r1 = style(clean,2,8,'blue');
const r2 = style(r1,2,5,'bold');
assert.equal(words(r2),words(clean));
assert.deepEqual(r2[1],plain('Mia','blue',true));
assert.deepEqual(style(r2,2,5,'bold'),r1);
assert.equal(words(style(r2,0,words(r2).length,'red')),words(clean));
const dates = ['2030-07','2030-07-11T16:04','2030-07-11T16:05','2030-07-11','','2030-08-01','2030-07-15'];
assert.deepEqual(ordered(dates.map(due=>({due})),false).map(t=>t.due),[dates[1],dates[2],dates[3],dates[6],dates[0],dates[5],dates[4]]);
// A broad period sorts immediately before its boundary minute. Never expand
// a label into a fabricated appointment time, including across month ends.
const day='2032-02-29';
const timeline=[
  '2032-02-28',day+'@morning',day+'T00:00',day+'T11:59',day+'@afternoon',
  day+'T12:00',day+'T17:59',day+'@evening',day+'T18:00',day+'T23:59',
  day,'2032-02','2032-03-01@morning',''
];
const unordered=timeline.map(due=>({due})).reverse();
assert.deepEqual(ordered(unordered,false).map(t=>t.due),timeline);
const periods=initial();
const reminder={id:'period:1',title:'准备笔试',kind:'test',due:day+'@afternoon',updatedAt:'2032-02-24T12:00:00.000Z'};
assert.equal(receive(periods,[reminder,reminder]).added,1);
const task=periods.tasks[0];
assert.equal(task.due,day+'@afternoon');
const moved={...reminder,due:day+'@evening',updatedAt:'2032-02-25T12:00:00.000Z'};
assert.equal(receive(periods,[moved,reminder]).updated,1);
assert.equal(task.due,day+'@evening');
task.timeLocked=true;
task.due=day+'@morning';
receive(periods,[{...moved,due:day+'T18:00',updatedAt:'2032-02-26T12:00:00.000Z'}]);
assert.equal(task.due,day+'@morning');
const store=initial();
receive(store,[{id:'mica:probe'}]);
assert.equal(store.tasks.length,0);
assert(store.probed);
const mail = {id:'m1', title:'示例 · 安排面试', due:'2030-06-10T12:30',kind:'interview',updatedAt:'2030-05-01T12:00:00.000Z'};
assert.equal(receive(store,[mail,mail,mail]).added,1);
assert.equal(store.welcome,false);
const later = {...mail,due:'2030-06-12T13:30',updatedAt:'2030-05-02T12:00:00.000Z'};
assert.equal(receive(store,[later,mail]).updated,1);
assert.equal(store.tasks[0].due,later.due);
const t=store.tasks[0];
t.textLocked=true;t.runs=[plain('我的笔记','red',true)];
receive(store,[{...mail,title:'不同文字',updatedAt:'2030-05-03T12:00:00.000Z'}]);
assert.equal(words(t.runs),'我的笔记');
assert.equal(t.due,mail.due);
t.done=true;
receive(store,[{...later,updatedAt:'2030-05-04T12:00:00.000Z'}]);
assert.equal(t.due,mail.due);
assert.equal(ordered(store.tasks,true).length,0);
store.removed.push(t.id);store.tasks=[];
receive(store,[mail,later]);
assert.equal(store.tasks.length,0);
console.log('Mica model tests passed');
