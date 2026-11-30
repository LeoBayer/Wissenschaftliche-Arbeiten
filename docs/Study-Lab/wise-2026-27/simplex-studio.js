(() => {
'use strict';
const root=document.getElementById('simplex-studio');if(!root)return;
const C=globalThis.SimplexCore,$=id=>root.querySelector('#sx-'+id),q=C.Q.of;
const k=(a,op,b)=>({a,op,b});
const cases=[
 {name:'Deckungsbeitrag · Max',sense:'max',c:[3,2],constraints:[k([1,1],'<=',4),k([1,0],'<=',2),k([0,1],'<=',3)],story:'Zwei Produkte liefern 3 und 2 GE Deckungsbeitrag je Einheit. Gemeinsame Kapazität: 4; Absatzgrenzen: 2 bzw. 3 Einheiten. Welche Mischung nutzt die Kapazität am besten?'},
 {name:'Bedarfsdeckung · Min / Phase I',sense:'min',c:[2,3],constraints:[k([1,1],'>=',4),k([1,0],'>=',1)],story:'Zwei Bezugsquellen kosten 2 bzw. 3 GE je Einheit. Mindestens 4 Einheiten insgesamt, davon mindestens 1 aus Quelle 1. Überschussvariablen allein bilden keine zulässige Startbasis.'},
 {name:'Gleichung · Phase I + II',sense:'min',c:[1,2],constraints:[k([1,1],'=',3),k([1,0],'<=',2)],story:'Genau 3 Einheiten werden benötigt; die günstigere Quelle kann höchstens 2 liefern. Das Gleichheitsziel benötigt hier eine künstliche Startvariable.'},
 {name:'Widerspruch · unzulässig',sense:'min',c:[1],constraints:[k([1],'>=',2),k([1],'<=',1)],story:'Mindestens 2 und höchstens 1 Einheit zugleich: Phase I prüft rechnerisch, ob überhaupt eine zulässige Lösung existiert.'},
 {name:'Null-Engpass · degeneriert',sense:'max',c:[1,1],constraints:[k([1,0],'<=',0),k([1,1],'<=',2)],story:'Produkt 1 darf nicht gefertigt werden. Ein Quotient von null ist zulässig: Die Basis kann wechseln, ohne den Zielfunktionswert zu verbessern.'},
 {name:'Unbeschränkt · fehlende Obergrenze',sense:'max',c:[1],constraints:[k([1],'>=',1)],story:'Mindestens 1 Einheit, positiver Deckungsbeitrag, aber keine obere Kapazitätsgrenze: Das Modell besitzt keinen endlichen maximalen Wert.'}
];
cases.push({name:'Alternative Optima',sense:'max',c:[1,1],constraints:[k([1,1],'<=',4)],story:'Jeder Punkt auf x1+x2=4 ist optimal. Vergleiche (4,0) und (0,4): beide liefern 4.'},{name:'Negative rechte Seite',sense:'min',c:[1],constraints:[k([-1],'<=',-4)],story:'−x1 ≤ −4 wird zu x1 ≥ 4 normalisiert. Das Minimum ist 4.'},{name:'Redundante Gleichungen',sense:'min',c:[1],constraints:[k([1],'=',1),k([2],'=',2)],story:'Die zweite Gleichung wiederholt die erste. Eine künstliche Null-Basiszeile muss vor Phase II entfernt werden.'});
let customModel=null;
let model,frames=[],index=0,timer=null,selectedCol=null;
const expr=a=>a.map((v,i)=>`${v}·x${i+1}`).join(' + ').replaceAll('+ -','− ');
function frame(state,text,extra={}){return {state,text,stable:true,...extra};}
function stop(){root.getAnimations({subtree:true}).forEach(a=>a.cancel());if(timer!==null)clearTimeout(timer);timer=null;$('play').textContent='Automatisch weiter';$('play').setAttribute('aria-pressed','false');}
function load(){stop();model=$('case').value==='custom'?customModel:cases[Number($('case').value)];selectedCol=null;const state=C.start(model);frames=[frame(state,'Startbasis: Nichtbasisvariablen sind 0; die rechte Seite enthält die Basiswerte.')];index=0;
 $('model').textContent=`${model.story} Original: ${model.sense} f = ${expr(model.c)}. `+model.constraints.map(c=>`${expr(c.a)} ${c.op.replace('<=','≤').replace('>=','≥')} ${c.b}`).join('; ')+'. Alle x ≥ 0.';
 $('conversion').textContent=model.sense==='max'?`Wir rechnen min g = −f = ${expr(model.c.map(v=>q(v).neg()))}. Nur die Zielfunktion wird negiert; Nebenbedingungen bleiben unverändert. Am Ende gilt f = −g.`:'Wir rechnen direkt min g = f. Der Originalwert entspricht dem internen Wert.';
 $('normalization').textContent=state.normalization.join(' ');$('feedback').textContent='';$('cell-feedback').textContent='';render();}
function advance(){
 if(index<frames.length-1){index++;render();return;}
 const f=frames[index],s=f.state,c=C.choice(s);
 if(frames.length>1800){stop();$('explanation').textContent='Schrittgrenze erreicht. Bitte ein kleineres Modell verwenden.';return;}
 if(!f.stable){stop();return;}
 if(c.kind==='pivot'){
  const details={row:c.row,col:c.col,ratios:c.ratios,source:s};
  frames.push(frame(s,`1 · Pivotspalte: ${s.names[c.col]} tritt ein. δ = ${c.delta[c.col]} > 0. Bei mehreren Kandidaten wählen wir den kleinsten Variablenindex (Bland-Regel).`,{...details,kind:'column'}));
  frames.push(frame(s,`2 · Quotiententest: nur positive Spalteneinträge zählen. Der kleinste nichtnegative Quotient liegt in Z${c.row+1}. Bei Gleichstand entscheidet der kleinere Basisvariablenindex.`,{...details,kind:'ratio'}));
  const p=C.pivot(s,c.row,c.col);
  for(const step of p.steps)frames.push(frame(step.after,step.text,{...details,step,kind:step.kind,stable:step.kind==='basis'}));
  index++;render();return;
 }
 if(c.kind==='phase-end'){
  const p=C.phaseTwo(s);for(const step of p.cleanup){if(step.after)frames.push(frame(step.after,'Bereinigung · '+step.text,{step,kind:step.kind,stable:step.kind==='basis'}));else if(step.state)frames.push(frame(step.state,'Bereinigung · '+step.text,{kind:'cleanup'}));}frames.push(frame(p.next,`Phase I endet mit w = 0: Das Originalproblem ist zulässig. ${p.cleanup.length?'Künstliche Null-Basisvariablen bereinigt; redundante Zeilen entfernt, falls erforderlich. ':''}Künstliche Spalten entfernt. Originalkosten eingesetzt und δ vollständig neu berechnet.`,{kind:'transition'}));index++;render();return;
 }
 stop();render();
}
function next(){
 // Selection/ratio/micro-operation frames are already queued.
 if(index<frames.length-1){index++;render();}else advance();
}
function formula(f,i,j){const step=f.step,s=f.state;if(step?.kind==='normalize'&&i===step.row)return `Z${i+1}, ${j===s.names.length?'b':s.names[j]}: ${step.before.rows[i][j]} / (${step.before.rows[i][step.col]}) = ${s.rows[i][j]}`;
 if(step?.kind==='eliminate'&&i===step.row)return `Z${i+1}, ${j===s.names.length?'b':s.names[j]}: ${step.before.rows[i][j]} − (${step.factor}) · (${step.before.rows[step.pivotRow][j]}) = ${s.rows[i][j]}`;
 return `Z${i+1}, ${j===s.names.length?'b':s.names[j]} = ${s.rows[i][j]}. ${step?'In diesem Teilschritt unverändert.':'Aktueller Koeffizient; die Originaleingaben stehen im Modell.'}`;}
function render(){
 const f=frames[index],s=f.state,c=C.choice(s),n=s.names.length;
 $('step').textContent=`Schritt ${index+1} · Phase ${s.phase} · ${f.stable?'Basis-Tableau':'Zeilenrechnung in Arbeit; Basiswechsel noch nicht abgeschlossen'}`;
 $('explanation').textContent=f.text;if(!matchMedia('(prefers-reduced-motion: reduce)').matches){$('explanation').getAnimations().forEach(a=>a.cancel());$('explanation').animate([{opacity:.3,transform:'translateY(.4rem)'},{opacity:1,transform:'none'}],{duration:350});}$('back').disabled=index===0;
 const end=index===frames.length-1&&['optimal','infeasible','unbounded'].includes(c.kind);
 $('next').disabled=end;$('play').disabled=end;
 if(end)stop();
 const table=$('table');table.replaceChildren();const caption=document.createElement('caption');caption.textContent='Kurskonvention: Minimierung; δ = Σ cB·a − c. Zahlen antippen: Herkunft und Rechenregel.';table.append(caption);
 const head=document.createElement('thead'),hr=document.createElement('tr');
 for(const title of ['cB','Basis',...s.names,'b','b/a']){const th=document.createElement('th');th.scope='col';th.textContent=title;hr.append(th);}head.append(hr);table.append(head);
 const body=document.createElement('tbody');
 s.rows.forEach((r,i)=>{const tr=document.createElement('tr');if(i===f.row)tr.classList.add('sx-row');
  for(const text of [String(s.cost[s.basis[i]]),s.names[s.basis[i]]]){const th=document.createElement('th');th.scope='row';th.textContent=text;tr.append(th);}
  r.forEach((v,j)=>{const td=document.createElement('td'),b=document.createElement('button');b.type='button';b.textContent=String(v);b.setAttribute('aria-label',`Zeile ${i+1}, ${j===n?'rechte Seite':s.names[j]}: ${v}. Rechenweg anzeigen`);b.onclick=()=>{showOrigin(f,i,j);};td.append(b);if(j===f.col){td.classList.add('sx-col');if(i===f.row){td.classList.add('sx-pivot');b.setAttribute('aria-label',`Pivotelement. ${b.getAttribute('aria-label')}`);}}tr.append(td);});
  const ratio=document.createElement('td');ratio.textContent=f.ratios?(f.ratios[i]===null?'– (a ≤ 0)':String(f.ratios[i])):'–';tr.append(ratio);body.append(tr);
 });table.append(body);
 const foot=document.createElement('tfoot'),dr=document.createElement('tr');for(const text of ['','δ',...Array.from({length:n+1},(_,j)=>f.stable?String(C.objective(s)[j]):'…'),'']){const td=document.createElement('td');if(f.stable&&dr.children.length>=2&&dr.children.length<n+3){const j=dr.children.length-2,b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>{$('origin').textContent=(j===n?'Zielwert':'δ für '+s.names[j])+': '+s.rows.map((r,i)=>`(${s.cost[s.basis[i]]}) · (${r[j]})`).join(' + ')+(j===n?'':` − (${s.cost[j]})`)+` = ${C.objective(s)[j]}`;};td.append(b);}else td.textContent=text;dr.append(td);}foot.append(dr);table.append(foot);
 $('costs').textContent='Aktuelle Kosten c: '+s.names.map((name,j)=>`${name}: ${s.cost[j]}`).join(' · ');
 $('origin').textContent=f.step?f.text+' · Tippe eine Zahl der bearbeiteten Zeile für ihre vollständige Rechnung an.':'Tippe eine Tableau-Zahl an. Rahmen = Pivotspalte; fett umrandete Zelle = Pivot; Zeilenmarkierung = austretende Basisvariable.';
 const sol=C.solution(s);
 $('result').textContent=!f.stable?'Zwischenzustand: Erst nach allen Zeilenoperationen ist die neue Basislösung ablesbar.':c.kind==='infeasible'?`Unzulässig: min w = ${C.objective(s).at(-1)} > 0. Künstliche Variablen können nicht alle null werden. Kein Originaloptimum.`:c.kind==='unbounded'?'Unbeschränkt: Verbessernde Spalte, aber kein positiver Eintrag für einen Engpass. Kein endlicher Optimalwert.':`Basislösung: ${sol.x.map((x,i)=>`x${i+1} = ${x}`).join(', ')}. ${s.phase===1?`Hilfsziel w = ${C.objective(s).at(-1)}; noch kein Originaloptimum.`:`Interner Wert g = ${sol.internal}; Original f = ${sol.value}. ${c.kind==='optimal'?'Optimal: alle δ ≤ 0.':'Noch nicht optimal.'}`}`;
 $('practice').hidden=!f.stable||c.kind!=='pivot';
 if(!$('practice').hidden){$('column').replaceChildren();const placeholder=new Option('Bitte wählen','');$('column').add(placeholder);s.names.forEach((name,j)=>{if(!s.basis.includes(j))$('column').add(new Option(name,String(j)));});$('row').replaceChildren(new Option('Bitte wählen',''));s.rows.forEach((_,i)=>$('row').add(new Option(`Z${i+1}`,String(i))));$('answer').value='';$('feedback').textContent='';$('cell-feedback').textContent='';}
 renderExtras(f);root.dataset.index=String(index);root.dataset.phase=String(s.phase);root.dataset.kind=c.kind;
}
$('check').onclick=()=>{const f=frames[index],s=f.state;const col=Number($('column').value),row=Number($('row').value);if($('column').value===''||$('row').value===''){$('feedback').textContent='Wähle zuerst eine Spalte und eine Zeile.';return;}
 try{C.pivot(s,row,col);selectedCol=col;$('feedback').textContent=`Richtig: ${s.names[col]} verbessert das Min-Ziel und Z${row+1} erfüllt den Quotiententest. Berechne nun die neue rechte Seite dieser Pivotzeile.`;}catch(e){$('feedback').textContent=s.basis.includes(col)||C.objective(s)[col].cmp(0)<=0?'Noch nicht: Eine eintretende Nichtbasisvariable braucht δ > 0.':'Noch nicht: Nutze nur a > 0 und wähle den kleinsten Quotienten b/a; null ist erlaubt.';}};
$('check-cell').onclick=()=>{const s=frames[index].state;if(selectedCol===null||$('column').value===''||$('row').value===''){$('cell-feedback').textContent='Prüfe zunächst eine zulässige Pivotwahl.';return;}try{const col=Number($('column').value),row=Number($('row').value);C.pivot(s,row,col);const target=s.rows[row].at(-1).div(s.rows[row][col]);$('cell-feedback').textContent=q($('answer').value).cmp(target)===0?'Richtig: Die gesamte Pivotzeile wird durch das Pivotelement geteilt.':'Noch nicht: Neue rechte Seite = alte rechte Seite / Pivotelement. Die Lösung bleibt verborgen.';}catch(e){$('cell-feedback').textContent='Prüfe Pivotwahl und Zahleneingabe (z. B. 3/2 oder 1,5).';}};
$('hint').onclick=()=>{$('feedback').textContent='Suche eine Nichtbasisspalte mit δ > 0. Teile dann b durch jeden positiven Eintrag dieser Spalte. Der kleinste Quotient begrenzt den zulässigen Anstieg.';};
$('column').onchange=$('row').onchange=()=>{selectedCol=null;$('feedback').textContent='Auswahl geändert – erneut prüfen.';$('cell-feedback').textContent='';};
$('case').onchange=load;$('reset').onclick=load;$('back').onclick=()=>{stop();selectedCol=null;if(index)index--;render();};$('next').onclick=()=>{stop();selectedCol=null;next();};
$('play').onclick=()=>{if(timer!==null){stop();return;}if(matchMedia('(prefers-reduced-motion: reduce)').matches){$('explanation').textContent='Reduzierte Bewegung aktiv: Bitte mit „Nächster Schritt“ im eigenen Tempo weitergehen.';return;}
 const tick=()=>{next();if(!$('next').disabled){timer=setTimeout(tick,Number($('speed').value));$('play').textContent='Pause';$('play').setAttribute('aria-pressed','true');}else stop();};timer=setTimeout(tick,Number($('speed').value));$('play').textContent='Pause';$('play').setAttribute('aria-pressed','true');};
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});

function showOrigin(f,i,j){
 (f.revealed??=new Set()).add(`${i}:${j}`);
 $('origin').textContent=formula(f,i,j);const box=$('flow');box.replaceChildren();const st=f.step;
 if(!st||!['normalize','eliminate'].includes(st.kind)||i!==st.row)return;
 const old=st.before.rows[i][j],factor=st.kind==='normalize'?st.before.rows[i][st.col]:st.factor;
 const terms=st.kind==='normalize'?[`Altzelle ${old}`,`÷ Pivot ${factor}`,`Neuzelle ${f.state.rows[i][j]}`]:[`Altzelle ${old}`,`− Faktor ${factor} × Pivotzeile ${st.before.rows[st.pivotRow][j]}`,`Neuzelle ${f.state.rows[i][j]}`];
 terms.forEach((t,k)=>{const el=document.createElement('span');el.textContent=t;box.append(el);if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate([{opacity:.2,transform:`translateX(${k===2?-24:24}px)`},{opacity:1,transform:'none'}],{duration:700,delay:k*180,fill:'backwards'});});
 const rows=$('table').querySelectorAll('tbody tr');[i,st.pivotRow??i].forEach(r=>rows[r]?.querySelectorAll('td')[j]?.classList.add('sx-source'));
}
function renderExtras(f){
 $('flow').replaceChildren();const s=f.state;
 const setup=$('setup-fields');setup.replaceChildren();
 if(index===0){const targets=[...s.basis.map((j,i)=>({label:`Basis Z${i+1}`,value:s.names[j],text:true})),...s.rows.flatMap((r,i)=>r.map((v,j)=>({label:`Z${i+1}, ${j===s.names.length?'b':s.names[j]}`,value:v}))),...s.cost.map((v,j)=>({label:`Kosten c(${s.names[j]})`,value:v})),...C.objective(s).map((v,j)=>({label:j===s.names.length?'Zielwert':`δ(${s.names[j]})`,value:v}))];
 for(const t of targets){const label=document.createElement('label');label.textContent=t.label+' ';const input=document.createElement('input');input.type='text';input.size=5;input.setAttribute('aria-label',t.label);input.dataset.expected=String(t.value);if(t.text)input.dataset.text='true';label.append(input);setup.append(label);}}
 $('setup').hidden=index!==0;
 const st=f.step;const active=st&&['normalize','eliminate'].includes(st.kind);$('operation').hidden=!active;
 if(active){$('operation-label').textContent=`${st.text}: Berechne ${s.names[0]} und b in Z${st.row+1} selbst. Die Werte im Tableau kannst du zur Kontrolle aufdecken.`;$('op-a').dataset.expected=String(s.rows[st.row][0]);$('op-b').dataset.expected=String(s.rows[st.row].at(-1));$('op-a').value='';$('op-b').value='';$('op-feedback').textContent='';}
 if(active){$('table').querySelectorAll('tbody tr')[st.row].querySelectorAll('button').forEach((b,j)=>{b.dataset.value=b.textContent;if(!f.revealed?.has(`${st.row}:${j}`))b.textContent='?';b.onclick=()=>{b.textContent=b.dataset.value;showOrigin(f,st.row,Array.from(b.parentElement.parentElement.querySelectorAll('td button')).indexOf(b));};});}
 const cb=$('basis-details');cb.textContent=s.basis.map((j,i)=>`Z${i+1}: Basis ${s.names[j]}, cB = c(${s.names[j]}) = ${s.cost[j]}, Wert = ${s.rows[i].at(-1)}`).join(' · ');
 const geo=$('geometry');geo.replaceChildren();if(model.c.length!==2||!f.stable)return;
 const num=v=>Number(q(v).n)/Number(q(v).d);const sol=C.solution(s),x=sol.x.map(num),bound=Math.max(5,...model.constraints.map(k=>Math.abs(num(k.b))),...x.map(Math.abs))*1.15;
 const pts=[];for(let i=0;i<=30;i++)for(let j=0;j<=30;j++){const a=i*bound/30,b=j*bound/30;if(model.constraints.every(k=>{const z=num(k.a[0])*a+num(k.a[1])*b-num(k.b);return k.op==='<='?z<=1e-8:k.op==='>='?z>=-1e-8:Math.abs(z)<bound/60;}))pts.push(`<circle cx="${30+a/bound*250}" cy="${280-b/bound*250}" r="2" fill="currentColor" opacity=".18"/>`);}
 geo.innerHTML=`<svg viewBox="0 0 330 310" role="img" aria-label="Zulässige Rasterpunkte und aktuelle Basislösung; Raster ist nur eine Anschauung, kein exakter Lösungsnachweis"><path d="M30 15V280H310" fill="none" stroke="currentColor"/>${pts.join('')}<circle cx="${30+x[0]/bound*250}" cy="${280-x[1]/bound*250}" r="6" fill="none" stroke="currentColor" stroke-width="3"/><text x="290" y="300" fill="currentColor">x1</text><text x="5" y="20" fill="currentColor">x2</text></svg><p>Raster = zulässige Punkte (nur Anschauung); Ring = aktuelle Basislösung (${sol.x.join(', ')}). Achsen von 0 bis ${bound.toFixed(1)}. Phase I kann außerhalb des Originalbereichs starten; bei Gleichheiten ist das Raster nur näherungsweise sichtbar.</p>`;
}
function checkInputs(inputs,out){let wrong=0,empty=0;inputs.forEach(input=>{try{if(!input.value.trim()){empty++;return;}const ok=input.dataset.text?input.value.trim()===input.dataset.expected:q(input.value).cmp(input.dataset.expected)===0;input.setAttribute('aria-invalid',String(!ok));if(!ok)wrong++;}catch(e){wrong++;}});out.textContent=empty?`Noch ${empty} Felder ausfüllen.`:wrong?`${wrong} Werte noch nicht richtig. Prüfe Vorzeichen, Einheitsbasis und δ = Σ cB·a − c.`:'Richtig: Alle eingegebenen Werte stimmen exakt.';}
const extra=document.createElement('section');extra.innerHTML=`
<details><summary>Eigene Modelle eingeben</summary><p>1–6 nichtnegative kontinuierliche Variablen, 1–8 Bedingungen. Kosten durch Leerzeichen trennen; jede Bedingung: Koeffizienten, dann &lt;=, &gt;= oder =, dann rechte Seite. Brüche und Dezimalkomma erlaubt. Beispiel: 1 1 &lt;= 4. Maximal Betrag 10000, Nenner 10000, 12 Zeichen je Zahl; keine freien oder ganzzahligen Variablen.</p><label>Ziel <select id="sx-sense"><option>max</option><option>min</option></select></label><label>Kosten <input id="sx-custom-c" value="3 2"></label><label>Nebenbedingungen <textarea id="sx-custom-rows" rows="4">1 1 &lt;= 4\n1 0 &lt;= 2\n0 1 &lt;= 3</textarea></label><button id="sx-custom-load" type="button">Eigenes Modell starten</button><p id="sx-custom-feedback" aria-live="polite"></p></details>
<details id="sx-setup"><summary>Starttableau selbst aufstellen</summary><p>Zuerst ohne Abschreiben lösen: jede Nebenbedingung normalisieren, Zusatzvariablen eintragen, Phase-I-Kosten setzen, dann δ berechnen. Die Tabelle darüber dient erst anschließend der Kontrolle.</p><div id="sx-setup-fields" class="sx-grid"></div><button id="sx-setup-check" type="button">Aufstellung prüfen</button><p id="sx-setup-feedback" aria-live="polite"></p></details>
<fieldset id="sx-operation" hidden><legend>Zeilenrechnung selbst ausführen</legend><p id="sx-operation-label"></p><label>Neuer x1-Koeffizient <input id="sx-op-a"></label><label>Neue rechte Seite <input id="sx-op-b"></label><button id="sx-op-check" type="button">Beide Werte prüfen</button><p id="sx-op-feedback" aria-live="polite"></p></fieldset>
<p id="sx-basis-details"></p><div id="sx-flow" class="sx-flow" aria-live="polite"></div><details><summary>2D-Anschauung der Basislösung</summary><div id="sx-geometry"></div></details>`;
root.append(extra);
root.insertBefore(extra.firstElementChild,$('model'));
root.insertBefore($('setup'),root.querySelector('.sx-controls'));
root.insertBefore($('operation'),root.querySelector('.sx-table-wrap'));
$('origin').after($('flow'));
$('costs').after($('basis-details'));
$('setup-check').onclick=()=>checkInputs(Array.from($('setup-fields').querySelectorAll('input')),$('setup-feedback'));
$('op-check').onclick=()=>checkInputs([$ ('op-a'),$('op-b')],$('op-feedback'));
$('custom-load').onclick=()=>{try{const parse=t=>{if(t.length>12)throw Error('Zahl zu lang.');const v=q(t);if(v.n>10000n*v.d||v.n< -10000n*v.d||v.d>10000n)throw Error('Zahl außerhalb der Eingabegrenzen.');return String(v);};const c=$('custom-c').value.trim().split(/\s+/).map(parse);const lines=$('custom-rows').value.trim().split(/\n/);const constraints=lines.map(line=>{const m=line.trim().match(/^(.*?)\s*(<=|>=|=)\s*(\S+)$/);if(!m)throw Error('Bedingung benötigt Koeffizienten, Vergleich und rechte Seite.');return k(m[1].trim().split(/\s+/).map(parse),m[2],parse(m[3]));});const candidate={name:'Eigenes Modell',story:'Eigenes kontinuierliches LP.',sense:$('sense').value,c,constraints};C.start(candidate);C.solve(candidate,200);customModel=candidate;if(!$('case').querySelector('[value="custom"]'))$('case').add(new Option('Eigenes Modell','custom'));$('case').value='custom';load();$('custom-feedback').textContent='Modell geprüft und geladen.';}catch(e){$('custom-feedback').textContent='Nicht geladen: '+e.message;}};

cases.forEach((c,i)=>$('case').add(new Option(c.name,String(i))));load();
})();
