(()=>{'use strict';
const $=id=>document.getElementById(id),f=(x,n=2)=>x.toLocaleString('de-DE',{minimumFractionDigits:n,maximumFractionDigits:n}),ids=['beta','eta','part','minute','mechanical','search','rework'],defaults=[2.929337,392.451199,128,30,10,15,693];
const ns='http://www.w3.org/2000/svg';function node(tag,attrs,text){const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));if(text!=null)el.textContent=text;return el;}
function update(){
 if(ids.some(id=>$(id).value===''||!$(id).checkValidity())){$('result').textContent='Bitte gültige Zahlen innerhalb der Eingabegrenzen verwenden.';$('curve').replaceChildren();$('numbers').replaceChildren();$('interpretation').textContent='';return;}
 const p=Object.fromEntries(ids.map(id=>[id,+$(id).value])),mode=$('comparison').value;p.calibration=mode==='uncalibrated'?0:20;p.referenceCalibration=mode==='compliant'?20:0;p.maxRisk=+$('risk').value;
 const r=NozzleModel.evaluate(p),best=r.best;
 if(!best){$('result').textContent='Im Zehnerraster ab 10 h erfüllt kein Intervall diese Risikogrenze.';$('curve').replaceChildren();$('numbers').replaceChildren();return;}
 $('result').textContent=`${Number.isFinite(best.T)?'Günstigstes zulässiges Intervall: '+f(best.T,0)+' h':'Kein vorbeugender Wechsel wirtschaftlicher als Alarmwechsel'} · ${f(best.k)} €/h · Vergleich: ${f(r.reference)} €/h · ${r.savings<0?'Mehrkosten':'Einsparung'}: ${f(Math.abs(r.savings))} € je 1.000 h.`;
 $('interpretation').textContent=`Wechselkosten: geplant ${f(r.cp)} €, nach Ausfall ${f(r.cf)} €. Mittlere Lebensdauer: ${f(r.mean)} h. ${Number.isFinite(best.T)?'Ausfall vor geplantem Termin: '+f(best.risk*100)+' % je Zyklus. ':''}`+(mode==='actual'?'Unterschiedliche Einmessstandards: Das ist kein reiner Strategievergleich. ':mode==='uncalibrated'?'Ohne Einmessen: nicht herstellerkonform, keine Handlungsempfehlung. ':'Beide Strategien enthalten 20 Minuten Einmessen. ')+(r.savings<0?'Auf dieser Vergleichsbasis ist kein Sparvorteil belegt.':'Die Aussage gilt nur für die eingestellten Annahmen.');
 const compact=$('curve').clientWidth<500,width=compact?400:760,height=compact?300:340,left=compact?52:62,right=compact?12:25,top=18,bottom=60,xmax=Math.min(5000,Math.max(600,Math.ceil(p.eta*1.8/100)*100)),pts=r.series.filter(v=>v.T<=xmax),lo=Math.max(0,Math.min(best.k,r.reference)*.8),hi=Math.max(r.reference*1.12,best.k*1.5,.1),x=T=>left+(width-left-right)*T/xmax,y=k=>height-bottom-(height-top-bottom)*(k-lo)/(hi-lo),svg=$('curve');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
 svg.replaceChildren(node('title',{id:'chart-title'},'Kosten je Sprühstunde'),node('desc',{id:'chart-description'},'Weinrot: Intervallwechsel. Gestrichelt: gewählte Alarmvergleichsstrategie. Werte auch in der Tabelle.'));
 for(let j=0;j<=4;j++){const v=lo+(hi-lo)*j/4;svg.append(node('line',{x1:left,y1:y(v),x2:width-right,y2:y(v),stroke:'currentColor',opacity:'.13'}),node('text',{x:left-8,y:y(v)+4,'text-anchor':'end'},f(v)));}
 for(let j=0;j<=(compact?3:5);j++){const T=xmax*j/(compact?3:5);svg.append(node('text',{x:x(T),y:height-bottom+22,'text-anchor':'middle'},f(T,0)));}
 svg.append(node('line',{x1:left,y1:y(r.reference),x2:width-right,y2:y(r.reference),stroke:'#b45309','stroke-width':2,'stroke-dasharray':'6 4'}));
 const clipped=pts.filter(v=>v.k>=lo&&v.k<=hi);svg.append(node('path',{d:clipped.map((v,i)=>(i?'L':'M')+x(v.T)+','+y(v.k)).join(' '),fill:'none',stroke:'#c84159','stroke-width':3}));
 if(Number.isFinite(best.T)&&best.T<=xmax)svg.append(node('circle',{cx:x(best.T),cy:y(best.k),r:5,fill:'#c84159'}));
 svg.append(node('text',{x:left,y:top+15},'€/Sprühstunde'),node('text',{x:width/2,y:height-10,'text-anchor':'middle'},'Maximales Düsenalter T [Sprühstunden]'));
 $('numbers').replaceChildren();const step=Math.max(10,Math.round(xmax/1000)*10);pts.filter(v=>v.T%(step*10)===0||v.T===best.T).forEach(v=>{const tr=document.createElement('tr');[f(v.T,0),f(v.k),f(v.risk*100)+' %'].forEach(t=>{const td=document.createElement('td');td.textContent=t;tr.append(td);});$('numbers').append(tr);});
}
[...ids,'comparison','risk'].forEach(id=>$(id).addEventListener('input',update));$('reset').onclick=()=>{ids.forEach((id,i)=>$(id).value=defaults[i]);$('comparison').value='compliant';$('risk').value='1';update();};window.addEventListener('resize',update);update();
})();
