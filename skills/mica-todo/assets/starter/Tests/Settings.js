const q=s=>document.querySelector(s);
const checks=[];
const ok=(condition,message)=>{if(!condition)throw Error(message);checks.push(message)};
q('#settings').click();
for(const a of document.getAnimations())a.finish();
const move=(el,f=.5,y=.5)=>{
  const b=el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,isPrimary:true,bubbles:true,clientX:b.left+f*b.width,clientY:b.top+y*b.height}));
};
const plate=q('.hoverPlate'),amount=q('#amount').textContent;
const colors=value=>Array.from(value.matchAll(/rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/gi),
  m=>m.slice(1).map(Number));
const neutral=(value,label)=>{
  const rgb=colors(value);
  ok(rgb.length>0&&rgb.every(c=>Math.max(...c)-Math.min(...c)<=3),label+' is neutral: '+value);
};
const backgrounds=el=>{
  const s=getComputedStyle(el);
  return [s.backgroundColor,s.backgroundImage,s.boxShadow].join(' ');
};
neutral(getComputedStyle(plate).backgroundColor,'hover plate');
ok(getComputedStyle(plate).backgroundImage==='none'&&getComputedStyle(plate).boxShadow==='none','flat row without spot');
neutral(getComputedStyle(q('#pin .switch'),'::before').backgroundImage,'active switch');
neutral(getComputedStyle(q('#hideDone .switch')).backgroundColor,'inactive switch');
neutral(getComputedStyle(q('.liquidRibbon')).backgroundImage,'slider');
neutral(getComputedStyle(q('#amount')).color,'current value');
neutral(getComputedStyle(q('.railHint')).color,'predicted value');
const noMovingLight=[plate,q('.liquidRibbon'),q('.thumbGlass'),q('.s-knob'),q('.s-glass')].every(el=>
  [null,'::before','::after'].every(part=>!getComputedStyle(el,part).backgroundImage.includes('radial-gradient')));
ok(noMovingLight&&!q('.railBead'),'no pointer light or glowing marker');
for(const id of ['pin','hideDone','help','bot','hide','quit']){
  const row=document.getElementById(id);
  move(row);
  ok(row.classList.contains('lit')&&document.querySelectorAll('.lit').length===1&&plate===q('.hoverPlate'),'shared highlight '+id);
}
const input=q('#glass'),t=q('.dialRail');
t.classList.add('keyboard');
neutral(getComputedStyle(t).outlineColor,'keyboard focus');
t.classList.remove('keyboard');
move(input,.1);
ok(t.classList.contains('predict')&&q('.railHint').textContent.includes('7%'),'rail previews value');
ok(q('#amount').textContent===amount&&q('.glassTrack').classList.contains('lit'),'no write on hover');
const before=backgrounds(plate);
move(input,.89);
ok(before===backgrounds(plate)&&!plate.style.getPropertyValue('--hot'),'row surface unchanged across horizontal travel');
move(input,(9+input.valueAsNumber*2.42)/260);
ok(t.classList.contains('onThumb')&&!t.classList.contains('predict'),'hover on thumb');
input.dispatchEvent(new PointerEvent('pointerleave'));
ok(!t.classList.contains('tracking'),'hover clears');
q('.sheet').dispatchEvent(new PointerEvent('pointerleave'));
ok(!q('.lit'),'no stuck highlight');
ok(q('.liquidRibbon').style.clipPath.startsWith('path('),'WebKit draws ribbon');
move(q('#help'),.23);
return checks;
