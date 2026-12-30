(() => {
  'use strict';
  const {q,clamp,rig,limit,animate,quiet,vanish}=MicaMotion;
  const wheel=q('#wheel'), dial=q('.dial');
  const buttons=Array.from(dial.querySelectorAll('button'));
  const bold=buttons.length-1, step=92/bold;
  const inks=buttons.slice(0,bold).map(b=>'var(--'+b.dataset.key+')');
  const angle=i=>-46+i*step;
  const point=i=>{
    const a=angle(i)*Math.PI/180;
    return {x:62+60*Math.sin(a),y:76-60*Math.cos(a)};
  };
  buttons.forEach((button,i)=>{
    const p=point(i);
    button.style.cssText='left:'+p.x+'px;top:'+p.y+'px';
  });
  let drag=null,option=null,onChoose=()=>{};
  const pose=rig({index:[0,1260,60],lift:[0,830,43],hold:[0,770,38]},
    ({index,lift,hold})=>{
      const push=limit.matches?0:clamp(lift.p,0,1);
      buttons.forEach((b,i)=>{
        const d=i-index.p,weight=Math.max(0,1-Math.abs(d)/1.25);
        const t=weight*weight;
        const rotation=angle(i);
        const a=rotation*Math.PI/180;
        const raise=(2.15*push-1.3*hold.p)*t;
        const spread=clamp(d,-1,1)*Math.max(0,2-Math.abs(d))*push*.85;
        const dx=Math.sin(a)*raise+Math.cos(a)*spread;
        const dy=-Math.cos(a)*raise+Math.sin(a)*spread;
        const scale=1+push*t*.15-.09*hold.p*t;
        b.firstElementChild.style.transform='translate('+dx+'px,'+dy+'px) rotate('+(i===bold?0:rotation)+'deg) scale('+scale+')';
      });
    });
  pose.go({},true);
  function target(index,pressed=false) {
    if(index<0)return pose.go({lift:0,hold:0});
    if(pose.axes.lift.p<.03)pose.go({index},true);
    pose.go({index,lift:1,hold:pressed?1:0});
  }
  function coords(e){
    const b=wheel.getBoundingClientRect();
    return {x:(e.clientX-b.left)*124/b.width,y:(e.clientY-b.top)*49/b.height};
  }
  // Angular sectors share borders. Dragging across them cannot fall through a
  // tiny gap, and releasing outside the ring always cancels.
  function under(p) {
    const dx=p.x-62,dy=76-p.y;
    const radius=Math.hypot(dx,dy);
    if(p.x<0||p.x>124||p.y<0||p.y>49||radius<38||radius>80)return -1;
    const degrees=Math.atan2(dx,dy)*180/Math.PI;
    if(Math.abs(degrees)>62)return -1;
    return clamp(Math.round((degrees+46)/step),0,bold);
  }
  function preview(i) {
    if(!option)return;
    option.style.setProperty('--try-ink',i>=0&&i!==bold?inks[i]:'inherit');
    option.classList.toggle('trying',i>=0&&i!==bold);
    option.classList.toggle('tryBold',i===bold);
  }
  function cancelDrag() {
    const ended=drag;drag=null;
    if(ended&&wheel.hasPointerCapture?.(ended.id))wheel.releasePointerCapture(ended.id);
    preview(-1);
    wheel.classList.remove('scrubbing');
    target(-1);
  }
  function move(e) {
    if(wheel.hidden||drag&&drag.id!==e.pointerId)return;
    const p=coords(e),i=under(p);
    target(i,!!drag);
    // Hover previews the ink without saving, dragging previews bold as well.
    preview(drag||i<bold?i:-1);
  }
  wheel.addEventListener('pointermove',move);
  wheel.addEventListener('pointerleave',()=>{if(!drag){preview(-1);target(-1)}});
  wheel.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag)return;
    const p=coords(e);
    const b=e.target.closest?.('button');
    const i=b?buttons.indexOf(b):under(p);
    if(i<0)return;
    e.preventDefault();
    drag={id:e.pointerId};
    if(wheel.hasPointerCapture && e.isTrusted) {
      try{wheel.setPointerCapture(e.pointerId)}catch{}
    }
    wheel.classList.add('scrubbing');
    target(i,true);
  });
  wheel.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const p=coords(e);
    const i=under(p);
    cancelDrag();
    if(i>=0) {
      target(i);onChoose(buttons[i].dataset.key);
      animate(buttons[i].firstElementChild,[{scale:'.84'},{scale:'1.12',offset:.52},{scale:'1'}],250);
    }
  });
  for(const type of ['pointercancel','lostpointercapture']) {
    wheel.addEventListener(type,e=>{if(drag?.id===e.pointerId)cancelDrag()});
  }
  wheel.addEventListener('mousedown',e=>e.preventDefault());
  for(const b of buttons) {
    // Real pointer clicks are handled on release. Enter, Space and AX use click.
    b.onclick=e=>{if(!e.detail)onChoose(b.dataset.key)};
    b.onfocus=()=>target(buttons.indexOf(b));
    b.onkeydown=e=>{
      const direction={ArrowLeft:-1,ArrowRight:1}[e.key];
      if(!direction)return;
      e.preventDefault();buttons[(buttons.indexOf(b)+buttons.length+direction)%buttons.length].focus({preventScroll:true});
    };
  }
  function open(el,first,select) {
    option=el;onChoose=select;
    if(!first){preview(-1);return}
    quiet();
    document.querySelectorAll('.palette.echo,.panelEcho').forEach(e=>e.remove());
    const current=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
    pose.go({index:Math.max(0,current),lift:0,hold:0},true);
    animate(dial,[
      {opacity:0,translate:'0 4px',scale:'.87'},
      {opacity:1,translate:'0 0',scale:'1'}
    ],188,'cubic-bezier(.2,.72,.24,1)');
    buttons.forEach((b,i)=>{
      const p=point(i);
      b.style.transformOrigin=(10+62-p.x)+'px '+(13+76-p.y)+'px';
      animate(b,[{opacity:0,rotate:-angle(i)*.48+'deg'},{opacity:1,rotate:'0deg'}],
        200,'cubic-bezier(.15,.73,.18,1)',i*10);
    });
  }
  function close() {
    if(wheel.hidden)return;
    cancelDrag();pose.stop();option=null;
    vanish(wheel,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.88)'}],105);
    wheel.getAnimations({subtree:true}).forEach(a=>a.cancel());
  }
  window.MicaPalette={open,close,point};
})();
