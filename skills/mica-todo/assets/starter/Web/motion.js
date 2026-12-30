/* Finite, interruptible springs. There is no idle display loop. */
(() => {
  'use strict';
  const q = s => document.querySelector(s);
  const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
  const limit = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Set();
  let frame=0, previous=0;
  const request = () => { if(!frame) frame=requestAnimationFrame(tick) };
  function tick(time) {
    frame=0;
    const elapsed=previous ? clamp((time-previous)/1000,.001,.05) : 1/90;
    previous=time;
    const steps=Math.ceil(elapsed*180), dt=elapsed/steps;
    for(const node of active) {
      let moving=false;
      for(const axis of Object.values(node.axes)){
        for(let i=0;i<steps;i++){
          axis.v+=((axis.to-axis.p)*axis.k-axis.d*axis.v)*dt;
          axis.p+=axis.v*dt;
        }
        if(!limit.matches && (Math.abs(axis.to-axis.p)>.0006 || Math.abs(axis.v)>.009)) moving=true;
        else {axis.p=axis.to;axis.v=0}
      }
      node.paint(node.axes);
      if(!moving)active.delete(node);
    }
    if(active.size)request();else previous=0;
  }
  function rig(fields,paint) {
    const axes={};
    for(const [key,[start,k=680,d=39]] of Object.entries(fields))axes[key]={p:start,to:start,v:0,k,d};
    const obj={axes,paint,
      go(changes,jump=false){
        for(const [key,to] of Object.entries(changes)){
          const a=axes[key];a.to=to;
          if(limit.matches||jump){a.p=to;a.v=0}
        }
        if(jump||limit.matches) paint(axes);
        else {active.add(obj);request()}
      },
      stop(){active.delete(obj)}
    };
    return obj;
  }
  const lift='cubic-bezier(.2,.83,.17,1.09)', ease='cubic-bezier(.18,.81,.21,1)';
  function animate(el,frames,duration=280,easing=ease,delay=0) {
    if(!el||limit.matches)return;
    return el.animate(frames,{duration,easing,delay,fill:'backwards'});
  }
  function vanish(el,frames,duration) {
    if(limit.matches||el.hidden)return;
    const copy=el.cloneNode(true);
    copy.inert=true;copy.setAttribute('aria-hidden','true');
    copy.classList.add('echo');
    const elements=[copy,...copy.querySelectorAll('[id]')];
    // CSS for a closing copy uses classes and a separate SVG namespace.
    const prefix='out'+(++vanish.index)+'-';
    for(const x of elements) {
      if(!x.id)continue;
      const id=x.id;
      if(x.namespaceURI.includes('svg')) {
        for(const shape of copy.querySelectorAll('path,rect,use')) {
          for(const attr of ['fill','stroke','href']){
            const v=shape.getAttribute(attr);
            if(v?.includes('#'+id))shape.setAttribute(attr,v.replace('#'+id,'#'+prefix+id));
          }
        }
        x.id=prefix+id;
      } else x.removeAttribute('id');
    }
    document.body.append(copy);
    const animation=animate(copy,frames,duration,'cubic-bezier(.38,.02,.44,1)');
    if(animation)animation.finished.then(()=>copy.remove(),()=>copy.remove());
    else copy.remove();
  }
  vanish.index=0;
  const pane=q('#pane'),scroll=q('#content');
  const lens=document.createElement('div');lens.className='rowLight';pane.prepend(lens);
  const plus=q('#add'), settings=q('#settings');
  const light=rig({top:[0,560,39],h:[52,620,40],row:[0,350,33],px:[0],py:[0],sx:[0],sy:[0]},
    ({top,h,row,px,py,sx,sy})=>{
      const travel=clamp(top.v/2700,-.20,.20);
      lens.style.opacity=row.p;
      lens.style.height=h.p+'px';
      lens.style.transform='translate3d(0,'+top.p+'px,0) scale('+ (1-Math.abs(travel)*.19)+','+(1+Math.abs(travel))+')';
      plus.style.translate=px.p+'px '+py.p+'px';
      settings.style.translate=sx.p+'px '+sy.p+'px';
    });
  let pointerRow=null;
  function quiet() {
    pointerRow=null;
    light.go({row:0,px:0,py:0,sx:0,sy:0});
  }
  function follow(e) {
    if(limit.matches||!q('#modal').hidden||!q('#wheel').hidden||e.buttons) return;
    const {clientX:x,clientY:y}=e;
    const row=e.target.closest?.('.row');
    const goal={row:0};
    if(row&&!row.classList.contains('editing')){
      const b=row.getBoundingClientRect();
      const height=Math.min(b.height-7,innerHeight-14);
      const t=clamp(b.top+3.5,5,innerHeight-height-4);
      if(!pointerRow&&light.axes.row.p<.08)light.go({top:t,h:height},true);
      Object.assign(goal,{top:t,h:height,row:1});
    }
    pointerRow=row;
    for(const [key,cx] of [['p',innerWidth-29.5],['s',innerWidth-95]]) {
      const dx=x-cx,dy=y-32;
      const proximity=clamp(1-Math.hypot(dx,dy)/46,0,1);
      goal[key+'x']=dx*proximity*.26;goal[key+'y']=dy*proximity*.26;
    }
    light.go(goal);
  }
  document.addEventListener('pointermove',follow,{passive:true});
  document.documentElement.addEventListener('pointerleave',quiet);
  window.addEventListener('blur',quiet);
  scroll.addEventListener('scroll',quiet,{passive:true});
  document.addEventListener('pointerdown',e=>{
    const b=e.target.closest?.('button');
    if(!b || b.disabled||b.closest('#wheel,.mdp-picker'))return;
    if(b.closest('#tools,.ops,.entry-controls')||b.classList.contains('stamp'))
      animate(b,[{scale:'1'},{scale:'.89 1.06',offset:.19},{scale:'1.095 .97',offset:.51},{scale:'.996 1.01',offset:.78},{scale:'1'}],354,'ease-out');
  },{passive:true});

  // Preserve screen-space continuity when tasks are inserted, removed, or re-sorted.
  function capture() {
    const before=new Map();
    if(limit.matches)return before;
    for(const row of document.querySelectorAll('.row')){
      const box=row.getBoundingClientRect();
      if(box.bottom>=-120&&box.top<innerHeight+120)before.set(row.task.id,box.top);
    }
    return before;
  }
  function arrange(before,highlight) {
    quiet();
    if(limit.matches)return;
    for(const row of document.querySelectorAll('.row')){
      const box=row.getBoundingClientRect();
      if(box.top>innerHeight+130||box.bottom<-120)continue;
      const y=before.get(row.task.id);
      if(y!=null&&Math.abs(y-box.top)>.6&&Math.abs(y-box.top)<innerHeight+130) {
        animate(row,[{translate:'0 '+(y-box.top)+'px'},{translate:'0 0'}],395,lift);
      } else if(row.classList.contains('editing')||row.task.id===highlight) {
        animate(row,[{opacity:.12,translate:'0 -9px',scale:'.976 .91'},{opacity:1,translate:'0 0',scale:'1'}],295,lift);
      }
    }
  }
  const dialog=q('#dialog'),modal=q('#modal');
  let origin={x:innerWidth-60,y:32};
  function openPanel(target) {
    quiet();
    document.querySelectorAll('.panelEcho,.palette.echo').forEach(el=>el.remove());
    if(!modal.hidden){
      animate(dialog.firstElementChild,[{opacity:.32,translate:'10px 0'},{opacity:1,translate:'0 0'}],210);
      return;
    }
    const b=target?.getBoundingClientRect();
    if(b)origin={x:b.left+b.width/2,y:b.top+b.height/2};
    dialog.style.transformOrigin=clamp(origin.x-(innerWidth-296)/2,14,282)+'px '+clamp(origin.y/innerHeight*100,5,94)+'%';
    dialog.getAnimations().forEach(a=>a.cancel());
    animate(modal,[{opacity:0},{opacity:1}],185);
    animate(dialog,[
      {opacity:.48,transform:'scale(.18,.115)',borderRadius:'92px',offset:0},
      {opacity:1,transform:'scale(1.016,1.024)',borderRadius:'23px',offset:.68},
      {opacity:1,transform:'scale(.997,.994)',borderRadius:'22px',offset:.87},
      {transform:'none',borderRadius:'22px',offset:1}
    ],388,'cubic-bezier(.2,.63,.27,1)');
  }
  function closePanel(){
    if(modal.hidden||limit.matches)return;
    const b={x:dialog.offsetLeft,y:dialog.offsetTop,width:dialog.offsetWidth,height:dialog.offsetHeight};
    const current=getComputedStyle(dialog).transform;
    const part=document.createElement('div');
    part.className='panelEcho';part.style.cssText='left:'+b.x+'px;top:'+b.y+'px;width:'+b.width+'px;height:'+b.height+'px;transform-origin:'+dialog.style.transformOrigin;
    const inner=dialog.firstElementChild?.cloneNode(true);
    if(inner) {
      inner.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));
      part.append(inner);
    }
    part.inert=true;
    document.body.append(part);
    const a=animate(part,[{opacity:1,transform:current},{opacity:0,transform:'scale(.21,.16)'}],183,'cubic-bezier(.35,.05,.45,1)');
    if(a)a.finished.then(()=>part.remove(),()=>part.remove());else part.remove();
  }

  // Slider value stays exact. Only the optical sleeve follows with momentum.
  function slider(input, panel){
    const track=document.createElement('div');
    track.className='dialRail';
    input.before(track);track.append(input);
    const orb=document.createElement('i');orb.className='thumbGlass';track.append(orb);
    const visual=window.MicaSettings.rail(input,track,orb);
    input.addEventListener('keydown',e=>{if(/^(Arrow|Home|End|Page)/.test(e.key))track.classList.add('keyboard')});
    input.addEventListener('focus',()=>{if(input.matches(':focus-visible'))track.classList.add('keyboard')});
    input.addEventListener('blur',()=>track.classList.remove('keyboard'));
    // WKWebView may stop its native thumb drag when we capture the pointer for
    // live preview. Own the pointer gesture, retaining the accessible range for
    // keyboard and assistive input. Keep an off-centre grab under the finger.
    let held=null;
    const local=e=>{
      const b=input.getBoundingClientRect();
      return (e.clientX-b.left)*input.offsetWidth/Math.max(1,b.width)-9;
    };
    function update(e) {
      if(!held||held.id!==e.pointerId)return;
      const v=Math.round(clamp((local(e)-held.offset)*100/Math.max(1,input.offsetWidth-18),0,100));
      if(v===input.valueAsNumber)return;
      input.valueAsNumber=v;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    function finish(e) {
      if(!held||(e.pointerId!=null&&e.pointerId!==held.id))return;
      if(e.type==='pointerup')update(e);
      const {id,start}=held;
      held=null;
      window.removeEventListener('blur',finish);
      if(input.hasPointerCapture(id))input.releasePointerCapture(id);
      visual.end(e);track.classList.remove('held');
      panel.classList.remove('previewing');
      if(e.type==='pointercancel'||e.type==='cancel'){
        input.value=start;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      } else if(start!==input.value)input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    input.addEventListener('pointerdown',e=>{
      if(held||e.button!==0||e.isPrimary===false)return;
      e.preventDefault();
      input.focus({preventScroll:true});
      const dx=local(e)-(input.offsetWidth-18)*input.valueAsNumber/100;
      held={id:e.pointerId,start:input.value,offset:Math.abs(dx)<=15?dx:0};
      if(e.isTrusted)input.setPointerCapture(e.pointerId);
      window.addEventListener('blur',finish);
      track.classList.remove('keyboard');visual.begin(e);track.classList.add('held');
      panel.classList.add('previewing');
      update(e);
    });
    input.addEventListener('pointermove',update);
    for(const e of ['pointerup','pointercancel','lostpointercapture','cancel','blur'])input.addEventListener(e,finish);
    input.addEventListener('input',visual.change);
  }
  limit.addEventListener('change',()=>{quiet();if(limit.matches)document.getAnimations().forEach(a=>{if(Number.isFinite(a.effect?.getComputedTiming().endTime))a.finish()})});
  window.MicaMotion={q,clamp,rig,limit,animate,lift,ease,quiet,vanish,capture,arrange,openPanel,closePanel,slider};
})();
