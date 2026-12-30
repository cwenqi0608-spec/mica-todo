// A switch previews its position locally. Only the button's existing activation
// handler can write the preference, including any application-level veto.
(() => {
  'use strict';
  const {clamp, rig, limit} = window.MicaMotion;
  window.MicaSwitch = button => {
    const rail = button.querySelector('.switch');
    if (!rail || rail.classList.contains('s-glass')) return;
    rail.classList.add('s-glass');
    rail.setAttribute('aria-hidden','true');
    const knob = document.createElement('span');
    knob.className = 's-knob';
    rail.append(knob);
    const value = () => Number(button.getAttribute('aria-checked') === 'true');
    const travel = rail.offsetWidth - rail.offsetHeight;
    let grab = null, suppressClick = false;
    const motion = rig({
      position:[value(), 1090, 45], pressure:[0, 740, 34],
      near:[0, 610, 38], tug:[0, 740, 39]
    }, ({position,pressure,near,tug}) => {
      const v = clamp(position.v/13, -1, 1);
      const p = clamp(pressure.p, 0, 1), h = near.p;
      const x = position.p * travel + tug.p;
      const sx = 1 + .13*h + .43*p + Math.abs(v)*.32;
      const sy = 1 + .105*h + .22*p - Math.abs(v)*.105;
      knob.style.transform = 'translate3d('+x.toFixed(2)+'px,0,0) scale('+sx.toFixed(3)+','+sy.toFixed(3)+')';
      rail.style.setProperty('--s-fill',clamp(position.p,0,1).toFixed(3));
    });
    motion.go({},true);
    const relax = () => motion.go({near:0,tug:0});
    function hover(e) {
      if (limit.matches || e.pointerType === 'touch' || e.buttons) return relax();
      const r=rail.getBoundingClientRect();
      const x=e.clientX-r.left, y=e.clientY-r.top-r.height/2;
      const distance=Math.hypot(Math.max(-x,0,x-r.width),y*.76);
      const near=clamp(1-distance/46,0,1);
      const offset=x-r.height/2-value()*(r.width-r.height);
      motion.go({near,tug:clamp(offset*.13,-1.45,1.45)*near});
    }
    const set = next => {
      if (button.isConnected && value() !== next && !button.disabled) button.click();
      motion.go({position:value(),tug:0});
    };
    function preview(e) {
      const {bounds:r,left,span} = grab;
      const inside = e.clientX >= r.left-6 && e.clientX <= r.right+6 &&
        e.clientY >= r.top-5 && e.clientY <= r.bottom+5;
      const dx=e.clientX-grab.x;
      if (Math.abs(dx)>2.5) grab.moved=true;
      grab.valid = inside;
      grab.at = grab.moved ? clamp((e.clientX-left)/span,0,1) : grab.start;
      rail.classList.toggle('s-out',!inside);
      const at=inside ? grab.at : grab.start;
      const pull=inside && !limit.matches ? clamp((e.clientX-left-at*span)*.17,-1.35,1.35) : 0;
      motion.go({position:at,pressure:inside?1:0,tug:pull});
    }
    function finish(e) {
      if (!grab || (e.pointerId != null && e.pointerId !== grab.id)) return;
      if (e.type==='pointerup') preview(e);
      const g=grab;
      grab=null;
      window.removeEventListener('blur',finish);
      window.removeEventListener('keydown',escape,true);
      if (button.hasPointerCapture(g.id)) button.releasePointerCapture(g.id);
      rail.classList.remove('s-hold','s-out');
      motion.go({pressure:0});
      if (e.type==='pointerup' && g.valid && value()===g.start) {
        set(g.moved ? Number(g.at>=.5) : 1-g.start);
        hover(e);
      } else {
        motion.go({position:value()});
        relax();
      }
    }
    function escape(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      finish(e);
    }
    button.addEventListener('pointerdown',e=>{
      if (grab || e.button!==0 || button.disabled || (e.pointerType==='touch'&&!e.isPrimary)) return;
      suppressClick=false;
      const r=rail.getBoundingClientRect();
      if (e.clientX<r.left-4 || e.clientX>r.right+4 || e.clientY<r.top-4 || e.clientY>r.bottom+4) return;
      e.preventDefault();
      suppressClick=true;
      const span=Math.max(r.width-r.height,1), start=value();
      // A thumb grab keeps the original contact point. A click on the track
      // remains a simple toggle until it passes the drag threshold.
      const center=r.left+r.height/2;
      const offset=e.clientX-center-start*span;
      grab={id:e.pointerId,x:e.clientX,bounds:r,span,start,valid:true,moved:false,
        left:center+(Math.abs(offset)<=r.height/2 ? offset : 0)};
      if (e.isTrusted) button.setPointerCapture(e.pointerId);
      window.addEventListener('blur',finish);
      window.addEventListener('keydown',escape,true);
      rail.classList.add('s-hold');
      motion.go({near:0});
      preview(e);
    });
    button.addEventListener('pointermove',e=>{
      if (!grab) hover(e);
      else if (e.pointerId===grab.id) preview(e);
    });
    button.addEventListener('pointerleave',()=>{if(!grab)relax()});
    for (const type of ['pointerup','pointercancel','lostpointercapture','cancel','blur'])
      button.addEventListener(type,finish);
    // Native click follows pointerup in WebKit even after preventDefault.
    // Space, Return, assistive activation and button.click() carry detail 0.
    button.addEventListener('click',e=>{
      if (!suppressClick || !e.detail) return;
      suppressClick=false;
      e.preventDefault();e.stopImmediatePropagation();
    },true);
    button.addEventListener('click',()=>motion.go({position:value(),tug:0}));
    button.addEventListener('keydown',e=>{
      if (grab || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
        e.preventDefault();
        set(Number(e.key==='ArrowRight'));
      }
    });
  };
})();
