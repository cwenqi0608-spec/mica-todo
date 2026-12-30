// One gray selection shared by all menu rows. Only the selection moves between
// targets; hit boxes and type baselines stay in place while the user clicks.
(() => {
  'use strict';
  const {clamp,rig,animate,limit}=window.MicaMotion;
  const n=v=>v.toFixed(2), px=v=>n(v)+'px';
  function bind(sheet) {
    const plate=document.createElement('i');
    plate.className='hoverPlate';plate.setAttribute('aria-hidden','true');
    sheet.classList.add('responsiveSheet');
    sheet.prepend(plate);
    const motion=rig({
      x:[0,910,49],y:[0,870,45],w:[0,820,46],h:[0,820,45],
      alpha:[0,870,47],down:[0,1110,42]
    },({x,y,w,h,alpha,down})=>{
      const speed=limit.matches?0:Math.min(Math.abs(y.v)/1080,1);
      plate.style.width=px(w.p);
      plate.style.height=px(h.p);
      plate.style.opacity=clamp(alpha.p,0,1);
      plate.style.transform='translate3d('+px(x.p)+','+px(y.p)+',0) scale('+
        (1-.009*speed-.013*down.p)+','+(1+.16*speed-.04*down.p)+')';
      plate.style.setProperty('--press',n(down.p));
    });
    let current=null;
    function leave(){
      current?.classList.remove('lit');current=null;
      motion.go({alpha:0,down:0});
    }
    function aim(e) {
      if(!sheet.isConnected||sheet.closest('.previewing'))return leave();
      let target=e.target.closest?.('.glassTrack,button.pref,button.link,button.primary,.shortcut');
      if(!target||target.disabled){
        // Cross separators without flashing the highlight off and back on.
        if(current && e.target.classList.contains('sep'))return;
        if(current && e.target===sheet){
          const b=current.getBoundingClientRect();
          if(e.clientY>b.top-12&&e.clientY<b.bottom+12)return;
        }
        return leave();
      }
      if(current!==target){
        current?.classList.remove('lit');
        current=target;current.classList.add('lit');
      }
      const bounds=sheet.getBoundingClientRect(), b=target.getBoundingClientRect();
      const sx=sheet.offsetWidth/bounds.width,sy=sheet.offsetHeight/bounds.height;
      const slider=target.classList.contains('glassTrack');
      const pad=slider?2:target.classList.contains('primary')?4:10;
      const height=b.height*sy+(slider?1:target.classList.contains('link')?7:-2);
      const x=(b.left-bounds.left)*sx-pad;
      const y=(b.top-bounds.top)*sy+(b.height*sy-height)/2;
      const width=b.width*sx+pad*2;
      const loc={x,y,w:width,h:height};
      if(motion.axes.alpha.p<.045)motion.go(loc,true);
      motion.go({...loc,alpha:1,down:e.type==='pointerdown'||e.buttons===1?1:0});
    }
    for(const event of ['pointerover','pointermove','pointerdown','pointerup'])
      sheet.addEventListener(event,aim,{passive:true});
    sheet.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))aim(e)});
    sheet.addEventListener('focusout',leave);
    for(const event of ['pointerleave','pointercancel'])sheet.addEventListener(event,leave);
    sheet.addEventListener('click',e=>{
      const el=e.target.closest?.('button');
      if(el&&!el.matches('[role=switch]'))animate(el,[{scale:'1'},{scale:'.963',offset:.32},{scale:'1'}],195);
    });
    window.addEventListener('blur',leave);
    sheet.releaseMotion=()=>{window.removeEventListener('blur',leave);motion.stop()};
  }

  // A shaped ribbon changes thickness locally. The native range remains
  // rectangular, so neither lens deformation nor the end stop alters hit tests.
  function rail(input,track,orb) {
    const water=document.createElement('i');
    water.className='liquidRibbon';
    water.setAttribute('aria-hidden','true');
    track.prepend(water);
    const group=track.closest('.glassTrack');
    const label=group.querySelector('label');
    const predicted=document.createElement('span');
    predicted.className='railHint';predicted.setAttribute('aria-hidden','true');
    label.append(predicted);
    let active=false;
    const width=input.offsetWidth, span=width-18;
    const center=()=>9+span*input.valueAsNumber/100;
    const shapeMotion=rig({
      x:[center(),1750,71],hover:[0,680,39],hot:[0,800,37],grab:[0,790,34],
      at:[center(),1750,72],rise:[0,580,32],tug:[0,1000,42],over:[0,690,31]
    },({x,hover,hot,grab,at,rise,tug,over})=>{
      const reduced=limit.matches;
      const focus=clamp(hover.p,0,1),press=clamp(grab.p,0,1.08);
      const stretch=reduced?0:clamp(Math.abs(x.v)/830,0,1);
      const near=hot.p;
      const pos=clamp(x.p,9,width-9);
      const pointer=clamp(at.p,9,width-9);
      const spot=active ? pos : pointer;
      const edge=over.p;
      const power=reduced?0:focus;
      const r=3+focus*1.15+press*.68;
      const bend=reduced?0:rise.p;
      const exp=-1/(2*18*18);
      const effect=dist=>Math.exp(exp*dist*dist);
      const extra=power*(1.55+press*.85);
      // Sample a Gaussian bump on both edges with fixed round end caps.
      const shape=[];
      for(let i=0;i<=44;i++){
        const dx=r+(width-2*r)*i/44;
        const f=effect(dx-spot)*Math.min(1,i/3,(44-i)/3);
        shape.push([n(dx),n(16-r+(bend-extra)*f),n(16+r+(bend+extra)*f)]);
      }
      const path='M'+shape.map(p=>p[0]+' '+p[1]).join(' L')+
        ' a'+n(r)+' '+n(r)+' 0 0 1 0 '+n(2*r)+' L'+shape.reverse().map(p=>p[0]+' '+p[2]).join(' L')+
        ' a'+n(r)+' '+n(r)+' 0 0 1 0 -'+n(2*r)+' Z';
      water.style.clipPath='path("'+path+'")';
      water.style.setProperty('--fill',px(pos));
      water.style.transform='scaleX('+(1+Math.abs(edge)*.0027)+')';
      water.style.transformOrigin=edge<0?'right center':'left center';
      const sizeX=1+near*.17+press*.32+stretch*.26;
      const sizeY=1+near*.11+press*.17-stretch*.08;
      const centerY=16+bend*effect(spot-pos);
      orb.style.transform='translate3d('+px(pos+tug.p+edge)+','+px(centerY)+',0) scale('+sizeX+','+sizeY+')';
    });
    const rest=()=>{if(!active) {
      track.classList.remove('tracking','onThumb','predict');
      shapeMotion.go({hover:0,hot:0,rise:0,tug:0,over:0});
    }};
    function sense(e){
      const b=input.getBoundingClientRect();
      const x=(e.clientX-b.left)*width/b.width;
      const y=(e.clientY-b.top)*32/b.height-16;
      const dx=x-center(),distance=Math.abs(dx);
      const amount=clamp((x-9)/span,0,1);
      const over=active?clamp((x-clamp(x,9,width-9))*.14,-4.5,4.5):0;
      const hot=active?1:clamp(1-(distance-10)/25,0,1);
      track.classList.add('tracking');
      track.classList.toggle('onThumb',distance<=16);
      track.classList.toggle('predict',!active&&distance>20);
      predicted.textContent='→ '+Math.round(amount*100)+'%';
      if(shapeMotion.axes.hover.p<.04)shapeMotion.go({at:x},true);
      shapeMotion.go({at:x,hot,hover:1,over:limit.matches?0:over,
        rise:limit.matches?0:clamp(y*.29,-3.6,3.6)-(active?1.4:1.8),
        tug:active||limit.matches?0:hot*clamp(dx*.14,-2,2)});
    }
    for(const type of ['pointerenter','pointermove'])input.addEventListener(type,e=>{
      if(!active||input.hasPointerCapture(e.pointerId)||!e.isTrusted)sense(e);
    });
    input.addEventListener('pointerleave',rest);
    input.addEventListener('blur',rest);
    input.addEventListener('keydown',rest);
    shapeMotion.go({},true);
    return {
      change:()=>shapeMotion.go({x:center()}),
      begin(e){active=true;sense(e);shapeMotion.go({grab:1});track.classList.remove('predict')},
      end(e){
        active=false;
        shapeMotion.go({grab:0,over:0,x:center()});
        const r=input.getBoundingClientRect();
        if(e.type==='pointerup'&&e.pointerType!=='touch'&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)sense(e);
        else rest();
      }
    };
  }
  window.MicaSettings={bind,rail};
})();
