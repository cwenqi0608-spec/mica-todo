// Position the fan from the selected text. Include the first row, multilingual
// runs, exact bounds after moving scroll, multi-line ranges and both edges.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const state=Mica.initial();
state.welcome=false;
state.tasks=Array.from({length:18},(_,i)=>({id:'r'+i,due:'2027-01-02',runs:[Mica.plain(i===0?'准备第二轮面试，整理 PDF 和简历封面并提前发送给对方。':'准备第二轮面试，整理简历和作品集')]}));
window.boot(state);
const checks=[];
const check=(ok,name)=>{if(!ok)throw Error(name);checks.push(name)};
const finish=()=>document.getAnimations().forEach(a=>{if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish()});
function reset(){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));finish()}
function selectRow(i,a,b){
  const words=all('.words')[i],node=words.firstChild.firstChild;
  const r=new Range();
  r.setStart(node,a);r.setEnd(node,b);
  getSelection().removeAllRanges();getSelection().addRange(r);
  words.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
  const line=words.closest('.row').querySelector('.datelead');
  if(line.querySelector('.paletteOverlap')){
    check([...line.children].every(el=>getComputedStyle(el).visibility==='hidden'),
      'Date and pen clear the fan immediately '+i);
  }
  finish();
  const fan=q('#wheel').getBoundingClientRect(),sel=r.getBoundingClientRect();
  const x=(sel.left+sel.right)/2;
  check(!q('#wheel').hidden&&fan.bottom<=sel.top-4&&fan.top>=4,'above row '+i);
  check(fan.left<=x&&fan.right>=x&&fan.left>=0&&fan.right<=innerWidth,'anchored to selection '+i);
  if(x>=67&&x<=innerWidth-67)check(Math.abs(fan.left+fan.width/2-x)<=1,'centered selection '+i);
  check(q('.row.selected')===words.closest('.row'),'correct row '+i);
}
finish();
selectRow(0,0,1);reset();
check(!q('.paletteOverlap')&& !q('#rows').style.getPropertyValue('--headroom'),'reset space');
selectRow(0,0,22);reset();
selectRow(0,14,16);reset();
selectRow(1,0,3);reset();
selectRow(1,5,10);reset();
const content=q('#content');
content.scrollTop=all('.words')[7].getBoundingClientRect().top-14;
selectRow(7,1,6);reset();
content.scrollTop=0;
selectRow(2,2,7);
q('[data-key=green]').click();
const lead=all('.datelead')[2];
check([...lead.children].every(el=>getComputedStyle(el).visibility==='hidden'),'Green keeps date clear');
reset();
check(getComputedStyle(lead.querySelector('.stamp')).visibility==='visible','Date visible after closing');
selectRow(2,0,1);
return {checks:checks.length, result:'passed'};
