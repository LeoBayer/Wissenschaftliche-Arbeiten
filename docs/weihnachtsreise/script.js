(() => {
'use strict';
document.documentElement.classList.add('js');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const paths = [...document.querySelectorAll('.draw')].map(path => ({path, length:path.getTotalLength()}));
let pending = false;
function update() {
  document.documentElement.classList.toggle('motion', !reduce.matches);
  const rect = document.querySelector('.unwrap-scroll').getBoundingClientRect();
  const unwrap = reduce.matches ? 0 : Math.max(0, Math.min(1, -rect.top / Math.max(1,rect.height-innerHeight)));
  document.querySelector('.present').style.setProperty('--unwrap',unwrap);

  paths.forEach(({path,length}) => {
    const area = path.closest('.stop') || document.querySelector('.journey');
    const rect = area.getBoundingClientRect();
    const artRect = path.ownerSVGElement.getBoundingClientRect();
    const isThread = path.closest('.thread');
    const progress = reduce.matches ? 1 : Math.max(0, Math.min(1,
      isThread ? (innerHeight * .6 - rect.top) / rect.height
               : (innerHeight * .72 - artRect.top) / Math.max(artRect.height, innerHeight * .38)));
    if (isThread) {
      const point = path.getPointAtLength(length * progress);
      const tip = document.querySelector('.thread-tip');
      tip.setAttribute('cx', point.x); tip.setAttribute('cy', point.y);
      // The ribbon SVG stretches with the page; compensate each axis so its tip stays circular.
      const svgRect = path.ownerSVGElement.getBoundingClientRect();
      tip.setAttribute('rx', 3.5 * 640 / Math.max(1, svgRect.width));
      tip.setAttribute('ry', 3.5 * 1600 / Math.max(1, svgRect.height));
      tip.style.opacity = !reduce.matches && progress > 0 && progress < 1 ? '1' : '0';
    }
    path.style.strokeDasharray = length;
    path.style.strokeDashoffset = length * (1 - progress);
  });
  pending = false;
}
function schedule(){if(!pending){pending=true;requestAnimationFrame(update);}}
addEventListener('scroll',schedule,{passive:true});
addEventListener('resize',schedule);
if(reduce.addEventListener) reduce.addEventListener('change',schedule);
else reduce.addListener(schedule);
document.querySelector('#unwrap').addEventListener('click', () => {
 document.querySelector('#unwrap').setAttribute('aria-expanded','true');
 document.querySelector('#reise').scrollIntoView({behavior:reduce.matches?'auto':'smooth'});
});
update();
})();
