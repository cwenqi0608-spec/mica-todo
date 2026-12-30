const assert=require('node:assert/strict');
class View extends EventTarget{
  constructor(){
    super();this.classList=new Set();this.classList.toggle=(x,v)=>v?this.classList.add(x):this.classList.delete(x);this.classList.remove=s=>this.classList.delete(s);
    this.style={setProperty(k,v){this[k]=v}};this.offsetWidth=260;this.value='68';
  }
  getBoundingClientRect(){return {width:260,left:47,right:307,height:32,top:101,bottom:133}}
  get valueAsNumber(){return +this.value}
  set valueAsNumber(v){this.value=String(v)}
  closest(){return this} querySelector(){return this} setAttribute(){}
  before(x){this.track=x} append(){} prepend(){} focus(){} hasPointerCapture(){return false}
}
global.window=new View();
global.innerWidth=354;global.innerHeight=373;
global.document=new View();
document.documentElement=new View();
document.querySelector=document.createElement=()=>new View();
global.matchMedia=()=>Object.assign(new View(),{matches:false});
const frames=[];
global.requestAnimationFrame=f=>frames.push(f);
require('../Web/motion.js');
require('../Web/settings.js');
const panel=new View(),input=new View();
window.MicaMotion.slider(input,panel);
let changes=0,updates=0;
input.addEventListener('change',()=>changes++);
input.addEventListener('input',()=>updates++);
const send=(type,x=0,pointerId=1,button=0)=>input.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{clientY:117,clientX:47+9+2.42*x,pointerId,button,isPrimary:true}));
send('pointerdown',68);assert(panel.classList.has('previewing'));
send('pointermove',51);assert.equal(input.value,'51');
send('pointerup',10,2);assert(panel.classList.has('previewing'));
send('pointerup',50);assert.equal(input.value,'50');assert.equal(changes,1);assert(!panel.classList.has('previewing'));
send('pointerdown',52);assert.equal(input.value,'50');
send('pointermove',-20);assert.equal(input.value,'0');
send('pointermove',125);assert.equal(input.value,'100');
send('pointercancel');assert.equal(input.value,'50');assert.equal(changes,1);
send('pointerdown',83);send('pointerup',83);assert.equal(input.value,'83');assert.equal(changes,2);
send('pointerdown',83);send('pointermove',32);send('cancel');assert.equal(input.value,'83');assert.equal(changes,2);
send('pointerdown',83);send('pointermove',30);window.dispatchEvent(new Event('blur'));assert(!panel.classList.has('previewing'));assert.equal(changes,3);
send('pointerdown',30);send('pointerup',68);assert.equal(changes,4);assert.equal(input.value,'68');
send("pointerdown",68);send("pointermove",12);
for(let i=1;i<=5;i++)frames.shift()(i*16);
send("pointerup",68);
let ticks=0;
while(frames.length&&ticks<120)frames.shift()((5 + ++ticks)*16);
assert(!frames.length);
console.log({changes,updates,ticks,final:input.value});
