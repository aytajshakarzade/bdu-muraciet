// Fine-pointer parallax: GPU transforms only, no tracking, network or sensor access.
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(hover: hover) and (pointer: fine)');
function tilt(surface,world,strength){
  let raf=0;
  function reset(){
    cancelAnimationFrame(raf);
    world.style.setProperty('--rx','0deg');
    world.style.setProperty('--ry','0deg');
  }
  surface.addEventListener('pointermove',event=>{
    if(motion.matches||document.documentElement.classList.contains('bilik-still')||!fine.matches||event.pointerType==='touch'){reset();return;}
    const box=surface.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const x=Math.max(-1,Math.min(1,(event.clientX-box.left)/box.width*2-1));
    const y=Math.max(-1,Math.min(1,(event.clientY-box.top)/box.height*2-1));
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{
      world.style.setProperty('--rx',(-y*strength).toFixed(2)+'deg');
      world.style.setProperty('--ry',(x*strength).toFixed(2)+'deg');
    });
  },{passive:true});
  surface.addEventListener('pointerleave',reset);
  surface.addEventListener('blur',reset);
  motion.addEventListener('change',reset);
}
const hero=document.querySelector('.welcome');
const world=document.querySelector('.scene-world');
if(hero&&world)tilt(hero,world,9);
for(const card of document.querySelectorAll('.services .service'))tilt(card,card,6);
