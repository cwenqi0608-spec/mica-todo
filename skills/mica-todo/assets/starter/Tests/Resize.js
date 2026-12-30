// Exercise the web side at the minimum AppKit size and the default one.
const q=s=>document.querySelector(s),box=s=>q(s).getBoundingClientRect();
const checks=[];
function ok(test,name){if(!test)throw Error(name);checks.push(name)}
function settle(){for(const a of document.getAnimations())if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish()}
const state=Mica.initial();
state.welcome=false;
state.tasks=Array.from({length:9},(_,i)=>({
  id:'sample'+i,due:'2030-12-31T19:40',kind:'chat',done:i===0,
  runs:[Mica.plain('面试准备及安排，带上双语简历与作品集')]
}));
window.boot(state);settle();
ok(box('.ops').right<=box('#tools').left,'long time, mail and edit fit before controls');
ok(q('#collapse').nextElementSibling===q('#add'),'minus immediately before plus');
ok(box('#grip').bottom<=innerHeight&&box('#grip').right<=innerWidth,'grip inside card');
const range=new Range();
range.selectNodeContents(q('.row.done .words span'));
const lineCount=range.getClientRects().length;
ok(lineCount>0&&document.querySelectorAll('.row.done .strike').length===lineCount,'strike per actual line');
if(innerWidth===280)ok(lineCount>1,'narrow strike reflows');
const snapshot=localStorage.getItem('mica-v1');
const scroller=q('#content');
scroller.scrollTop=80;
q('#collapse').click();window.command('expand');
ok(scroller.scrollTop===80,'scroll restored');
q('#add').click();settle();
const edit=q('.editing .words');
edit.textContent='尚未保存的草稿';edit.dispatchEvent(new InputEvent('input',{bubbles:true}));
q('#collapse').click();window.command('expand');
ok(q('.editing .words')===edit&&edit.textContent==='尚未保存的草稿','draft remains live');
ok(localStorage.getItem('mica-v1')===snapshot,'fold does not commit');
q('.cancel').click();settle();
q('#settings').click();settle();
ok(box('#glass').width===260,'constant rail during temporary expansion');
q('.close').click();settle();
q('.stamp').click();settle();
ok(box('.mdp-options').width===268,'calendar has full layout');
q('.mdp-cancel').click();settle();
q('.ops').style.opacity=1;
return {checks,width:innerWidth,ops:box('.ops').right,tools:box('#tools').left};
