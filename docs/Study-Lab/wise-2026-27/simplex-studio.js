(() => {
'use strict';
const root=document.getElementById('simplex-studio');if(!root)return;
const C=globalThis.SimplexCore,$=id=>root.querySelector('#sx-'+id),q=C.Q.of;
const roman=i=>['I','II','III','IV','V','VI','VII','VIII'][i]||String(i+1);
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
let customModel=null,model,frames=[],index=0,timer=null,selectedCol=null,selectedRow=null,inspected=null;
const expr=a=>a.map((v,i)=>`${v}·x${i+1}`).join(' + ').replaceAll('+ -','− ');
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const practiceMode=()=>$('mode').value==='practice';
const terminal=f=>['optimal','infeasible','unbounded'].includes(f.kind);
function formatNotation(scope=root){
 const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);const nodes=[];
 while(walker.nextNode()){const node=walker.currentNode;if(!node.parentElement.closest('sub,sup,script,style,select,textarea,input,svg,mjx-container,.sx-math'))nodes.push(node);}
 for(const node of nodes){const text=node.nodeValue,pattern=/\b([xsuacZ])(\d+)\b|\bcB\b|δj\b|\bxj\b/g;let match,last=0,fragment=null;
  while((match=pattern.exec(text))){fragment??=document.createDocumentFragment();fragment.append(text.slice(last,match.index));const token=match[0],base=match[1]||token[0],sub=match[2]||(token==='cB'?'B':'j');fragment.append(base,el('sub','',sub));last=pattern.lastIndex;}
  if(fragment){fragment.append(text.slice(last));node.replaceWith(fragment);}
 }
}
const texQ=v=>{const t=String(v);return t.includes('/')?`\\frac{${t.split('/')[0]}}{${t.split('/')[1]}}`:t;};
let mathQueue=Promise.resolve();
function typesetRules(){
 const engine=globalThis.MathJax;if(!engine?.typesetPromise)return;
 mathQueue=mathQueue.then(()=>engine.startup?.promise).then(()=>{
  const nodes=Array.from(root.querySelectorAll('.sx-math:not([data-typeset])')).filter(e=>e.isConnected);
  if(!nodes.length)return;nodes.forEach(e=>{e.dataset.typeset='true';e.textContent=`\\(${e.dataset.tex}\\)`;});
  return engine.typesetPromise(nodes);
 }).catch(()=>{root.querySelectorAll('.sx-math').forEach(e=>{if(!e.querySelector('mjx-container')){e.textContent=e.dataset.fallback;delete e.dataset.typeset;}});});
}
function mathRule(tex,fallback){const node=el('div','sx-math',fallback);node.dataset.tex=tex;node.dataset.fallback=fallback;return node;}
function clearMath(){const engine=globalThis.MathJax;if(engine?.typesetClear)engine.typesetClear(Array.from(root.querySelectorAll('.sx-math')));}
window.addEventListener('load',typesetRules);
function clearMotion(){root.getAnimations({subtree:true}).forEach(a=>a.cancel());root.querySelectorAll('.sx-flight').forEach(e=>e.remove());}

function stop(){clearMotion();if(timer!==null)clearTimeout(timer);timer=null;$('play').textContent=index===frames.length-1?'↻ Demo wiederholen':'▶ Demo abspielen';$('play').setAttribute('aria-pressed','false');}
function buildFrames(m){
 let s=C.start(m),out=[];const add=(kind,text,extra={})=>{if(out.length>=1800)throw Error('Anzeigegrenze von 1800 Schritten erreicht. Bitte ein kleineres Modell verwenden.');out.push({kind,text,state:s,stable:true,chapter:'pivot',...extra});};
 add('model','Zuerst das Modell: Was dürfen wir entscheiden, was begrenzt uns und was wollen wir optimieren?',{chapter:'setup'});
 add('conversion',m.sense==='max'?'Maximieren wird Minimieren: Wir negieren nur die Zielfunktion, nicht die Nebenbedingungen.':'Das Modell ist schon ein Minimierungsproblem. Die Kosten können direkt übernommen werden.',{chapter:'setup'});
 s.rows.forEach((_,row)=>add('constraint',`Nebenbedingung ${row+1} wird zu einer Tableau-Zeile. Zusatzvariablen machen aus Ungleichungen Gleichungen.`,{row,chapter:'setup'}));
 add('start-basis','Die Einheitsvektoren bilden die Startbasis. Nichtbasisvariablen sind 0; die rechten Seiten sind die Basiswerte.',{chapter:'setup'});
 add('cost','Jetzt ordnen wir jeder Basisvariable ihre Kosten cB zu. Diese Kosten bestimmen die δ-Zeile.',{chapter:'setup'});
 add('delta','Für jede Nichtbasisspalte berechnen wir δ = Σ cB·a − c. Klicke eine δ-Zelle an, um alle Summanden zu sehen.',{chapter:'setup'});
 for(let iteration=1;iteration<=201;iteration++){
  if(iteration>200)throw Error('Iterationsgrenze erreicht.');
  const c=C.choice(s);
  add('test','Prüfe zuerst die δ-Zeile: Kann eine Nichtbasisvariable das Minimierungsziel noch senken?',{iteration});
  if(c.kind==='pivot'){
   const source=s,details={row:c.row,col:c.col,ratios:c.ratios,source,iteration};
   add('column',`${s.names[c.col]} tritt ein: δ = ${c.delta[c.col]} > 0. Die Automatik nimmt den kleinsten geeigneten Variablenindex (Bland-Regel).`,details);
   add('ratio',`Wie weit darf ${s.names[c.col]} steigen? Nur positive Spalteneinträge liefern eine obere Grenze. ${roman(c.row)} hat den kleinsten zulässigen Quotienten.`,details);
   add('pivot',`Die Kreuzung von Spalte ${s.names[c.col]} und Zeile ${roman(c.row)} ist das Pivotelement ${s.rows[c.row][c.col]}. ${s.names[s.basis[c.row]]} verlässt die Basis.`,details);
   const p=C.pivot(s,c.row,c.col);p.steps.forEach(step=>{step.text=step.text.replace(/Z(\d+)/g,(_,n)=>roman(Number(n)-1));});
   for(const step of p.steps){s=step.after;add(step.kind,step.text,{...details,step,stable:step.kind==='basis',chapter:step.kind==='basis'?'basis':'arithmetic'});}
   add('recalculate','Die neue Basis steht. δ und Zielwert werden jetzt aus den neuen cB-Kosten berechnet.',{...details,chapter:'basis'});
  }else if(c.kind==='phase-end'){
   add('phase-check','Phase I erreicht w = 0. Es gibt eine zulässige Lösung des Originalproblems. Jetzt müssen künstliche Basisvariablen bereinigt werden.',{chapter:'phase',iteration});
   const p=C.phaseTwo(s);p.cleanup.forEach(step=>{step.text=step.text.replace(/Z(\d+)/g,(_,n)=>roman(Number(n)-1));});
   for(const step of p.cleanup){const source=s;s=step.after||step.state;add(step.kind,'Bereinigung · '+step.text,{step,source,row:step.row,col:step.col,stable:!step.after||step.kind==='basis',chapter:'phase',iteration});}
   const source=s;s=p.next;add('transition','Künstliche Spalten verschwinden. Für Phase II setzen wir die Originalkosten ein und berechnen δ neu.',{source,chapter:'phase',iteration});
  }else{
   add(c.kind,c.kind==='optimal'?'Alle δ ≤ 0: Keine Nichtbasisvariable verbessert das Min-Ziel. Wir lesen die optimale Lösung und den Originalzielwert ab.':c.kind==='infeasible'?'Phase I endet mit w > 0. Die künstlichen Variablen lassen sich nicht alle auf 0 bringen: Das Originalproblem ist unzulässig.':'Eine verbessernde Spalte hat keinen positiven Eintrag. Kein Quotient begrenzt den Anstieg: Das Modell ist unbeschränkt.',{chapter:'result',iteration,col:c.col,ratios:c.ratios});
   break;
  }
 }
 return out;
}
function load(){
 stop();training=null;setupDraft.clear();model=$('case').value==='custom'?customModel:cases[Number($('case').value)];frames=buildFrames(model);index=0;selectedCol=null;selectedRow=null;inspected=null;
 $('model').textContent=model.story;
 $('conversion').textContent=model.sense==='max'?`Wir rechnen min g = −f = ${expr(model.c.map(v=>q(v).neg()))}. Nur die Zielfunktion wird negiert; Nebenbedingungen bleiben unverändert. Am Ende gilt f_max = −g_min. Die optimalen x-Werte bleiben unverändert. Beispiel: g_min = −20 ⇒ f_max = 20.`:'Wir rechnen direkt min g = f. Der Originalwert entspricht dem internen Wert.';
 $('normalization').textContent=frames[0].state.normalization.join(' ');$('feedback').textContent='';$('cell-feedback').textContent='';$('timeline').max=String(frames.length-1);render();
}
function go(i){stop();index=Math.max(0,Math.min(frames.length-1,i));selectedCol=null;selectedRow=null;inspected=null;render();}
function next(){if(index<frames.length-1){index++;selectedCol=null;selectedRow=null;inspected=null;render();}}
function formula(f,i,j){const st=f.step,s=f.state;if(st?.kind==='normalize'&&i===st.row)return `${roman(i)}, ${j===s.names.length?'b':s.names[j]}: ${st.before.rows[i][j]} / (${st.before.rows[i][st.col]}) = ${s.rows[i][j]}`;
 if(st?.kind==='eliminate'&&i===st.row)return `${roman(i)}, ${j===s.names.length?'b':s.names[j]}: ${st.before.rows[i][j]} − (${st.factor}) · (${st.before.rows[st.pivotRow][j]}) = ${s.rows[i][j]}`;
 return `${roman(i)}, ${j===s.names.length?'b':s.names[j]} = ${s.rows[i][j]}. ${st?'In diesem Teilschritt unverändert.':'Aktueller Koeffizient; wähle eine Zeile oder Spalte, um sie im ganzen Tableau zu verfolgen.'}`;}
const stages=[['test','1','Verbesserung prüfen'],['column','2','Spalte wählen'],['ratio','3','Engpass suchen'],['pivot','4','Pivot markieren'],['normalize','5','Pivotzeile teilen'],['eliminate','6','Spalte nullen'],['basis','7','Basis wechseln']];
function render(){
 if($('mode').value!=='demo'){stop();renderTraining();return;}
 root.classList.remove('sx-training-active');$('training').hidden=true;
 clearMotion();clearMath();const f=frames[index],s=f.state,n=s.names.length,c=C.choice(s),table=$('table');
 root.dataset.index=String(index);root.dataset.phase=String(s.phase);root.dataset.kind=c.kind;root.dataset.frame=f.kind;root.dataset.mode=$('mode').value;
 $('step').textContent=`Schritt ${index+1} / ${frames.length} · Phase ${s.phase}${f.iteration?' · Runde '+f.iteration:''} · ${f.stable?'Basis-Tableau':'Zeilenrechnung in Arbeit; Basiswechsel folgt'}`;
 $('explanation').textContent=f.text;$('back').disabled=index===0;$('next').disabled=index===frames.length-1;
 $('timeline').value=String(index);$('progress').style.width=`${100*(index+1)/frames.length}%`;
 $('play').textContent=timer!==null?'Ⅱ Pause':index===frames.length-1?'↻ Demo wiederholen':'▶ Demo abspielen';
 $('table-caption').textContent=f.chapter==='setup'?'Vom Modell zum Starttableau':terminal(f)?'Lösung und Abbruchkriterium':`Phase ${s.phase} · ${f.iteration||1}. Simplex-Runde`;
 const rail=$('algorithm');rail.replaceChildren();let active=stages.findIndex(t=>t[0]===f.kind);if(f.kind==='recalculate')active=6;
 for(const [i,[kind,num,title]] of stages.entries()){
  const item=el('li',i===active?'is-current':i<active?'is-done':'');item.append(el('span','sx-stage-number',i<active?'✓':num),el('span','',title));if(i===active)item.setAttribute('aria-current','step');rail.append(item);
 }
 $('setup-guide').hidden=f.chapter!=='setup';$('algorithm').hidden=f.chapter==='setup';
 $('setup-guide').textContent=({model:'1 · Modell lesen',conversion:'2 · Min/Max umformen',constraint:'3 · Gleichungen aufstellen','start-basis':'4 · Einheitsbasis finden',cost:'5 · Basiskosten zuordnen',delta:'6 · δ-Zeile berechnen'})[f.kind]||'';
 $('phase-banner').textContent=s.phase===1?'PHASE I · Zulässigkeit herstellen · min w = Σ künstliche Variablen':'PHASE II · Originalziel optimieren · Kurskonvention min';
 const equations=$('equations');equations.replaceChildren();
 const objective=el('div','sx-equation'+(f.kind==='conversion'?' is-active':''));objective.append(el('strong','',`${model.sense} f = ${expr(model.c)}`));if(f.kind!=='model')objective.append(el('span','sx-equation-arrow','↓'),el('span','',`min ${s.phase===1?'g (erst nach Phase I)':'g'} = ${expr(model.c.map(v=>model.sense==='max'?q(v).neg():v))}`));equations.append(objective);
 model.constraints.forEach((constraint,i)=>{const row=el('div','sx-equation'+(f.kind==='constraint'&&i===f.row?' is-active':''));row.append(el('span','',`${expr(constraint.a)} ${constraint.op.replace('<=','≤').replace('>=','≥')} ${constraint.b}`));if(f.chapter!=='setup'||!['model','conversion'].includes(f.kind))row.append(el('span','sx-equation-arrow','→'),el('span','',frames[0].state.rows[i].slice(0,-1).map((v,j)=>v.cmp(0)!==0?`${v}·${frames[0].state.names[j]}`:null).filter(Boolean).join(' + ').replaceAll('+ -','− ')+' = '+frames[0].state.rows[i].at(-1)));equations.append(row);});
 equations.hidden=!['model','conversion','constraint'].includes(f.kind);
 if(!equations.hidden){
  const texExpr=a=>a.map((v,j)=>`${texQ(v)}\\,x_{${j+1}}`).join('+').replaceAll('+-','-');
  const eqNodes=equations.querySelectorAll('.sx-equation');
  eqNodes[0].replaceChildren(mathRule(`\\${model.sense} f=${texExpr(model.c)}`,`${model.sense} f = ${expr(model.c)}`));
  if(f.kind!=='model')eqNodes[0].append(mathRule(`\\min g=${texExpr(model.c.map(v=>model.sense==='max'?q(v).neg():v))}`,`min g = ${expr(model.c.map(v=>model.sense==='max'?q(v).neg():v))}`));
  model.constraints.forEach((v,i)=>{
   let tex=`${texExpr(v.a)} ${v.op==='<='?'\\le':v.op==='>='?'\\ge':'='} ${texQ(v.b)}`;
   if(!['model','conversion'].includes(f.kind)){
    const initial=frames[0].state,terms=initial.rows[i].slice(0,-1).flatMap((a,j)=>a.cmp(0)===0?[]:[`${texQ(a)}\\,${initial.names[j].replace(/([a-z])(\d+)/g,'$1_{$2}')}`]);
    tex+=`\\;\\Longrightarrow\\; ${terms.join('+').replaceAll('+-','-')}=${texQ(initial.rows[i].at(-1))}`;
   }
   eqNodes[i+1].replaceChildren(mathRule(tex,`${expr(v.a)} ${v.op} ${v.b}`));
  });
 }

 table.replaceChildren();const caption=el('caption','','Min-Tableau · δ = Σ cB·a − c · Spaltenkopf, Zeilenkopf oder Zahl antippen.');table.append(caption);
 const head=el('thead'),costRow=el('tr','sx-objective-row');
 const costLabel=el('th','',s.phase===1?'c · Hilfsziel w':'c · Min-Ziel g');costLabel.colSpan=2;costRow.append(costLabel);
 s.cost.forEach((v,j)=>{const th=el('th');th.scope='col';th.dataset.cost=String(j);th.dataset.col=String(j);const b=el('button','sx-cost-select',String(v));b.type='button';b.setAttribute('aria-label',`Zielkoeffizient c für ${s.names[j]}: ${v}. Bedeutung erklären`);b.onclick=()=>showCost(j);th.append(b);costRow.append(th);});costRow.append(el('th','','–'),el('th','','–'));head.append(costRow);
 const hr=el('tr');for(const [j,title] of ['Zeile','cB',...s.names,'b','b/a'].entries()){const th=el('th');th.scope='col';if(j>=2&&j<n+2){const b=el('button','sx-col-select',title);b.type='button';b.dataset.col=String(j-2);th.dataset.col=String(j-2);b.setAttribute('aria-label',`Spalte ${title} auswählen`);b.onclick=()=>selectColumn(j-2);th.append(b);}else th.textContent=title;hr.append(th);}head.append(hr);table.append(head);
 const body=el('tbody');s.rows.forEach((r,i)=>{const tr=el('tr');tr.dataset.row=String(i);const cb=el('th','sx-cb',String(s.cost[s.basis[i]]));cb.scope='row';const cbButton=el('button','sx-cost-select',String(s.cost[s.basis[i]]));cbButton.type='button';cbButton.setAttribute('aria-label',`Basiskosten Zeile ${i+1} erklären`);cbButton.onclick=()=>showCost(s.basis[i],i);cb.replaceChildren(cbButton);const rowHeading=el('th','sx-row-heading');rowHeading.scope='row';const basis=el('td','sx-basis-variable',s.names[s.basis[i]]);const rowButton=el('button','sx-row-select',roman(i));rowButton.type='button';rowButton.dataset.row=String(i);rowButton.setAttribute('aria-label',`Zeile ${i+1} auswählen, Basis ${s.names[s.basis[i]]}`);rowButton.onclick=()=>selectRow(i);rowHeading.append(rowButton);tr.append(rowHeading,cb);
  r.forEach((v,j)=>{const td=el('td');td.dataset.col=String(j);const b=el('button','sx-cell');b.type='button';b.setAttribute('aria-label',`Zeile ${i+1}, ${j===n?'rechte Seite':s.names[j]}: ${v}. Rechenweg anzeigen`);const active=f.step&&['normalize','eliminate'].includes(f.kind)&&i===f.step.row;
   if(active&&!practiceMode())b.append(el('small','sx-old',String(f.step.before.rows[i][j])),el('span','sx-cell-arrow','↓'));
   if(active&&practiceMode()&&!f.revealed?.has(`${i}:${j}`))b.setAttribute('aria-label',`Zeile ${i+1}, ${j===n?'rechte Seite':s.names[j]}: Wert verdeckt. Zum Aufdecken aktivieren`);
   const value=el('span','sx-value',active&&practiceMode()&&!f.revealed?.has(`${i}:${j}`)?'?':String(v));b.append(value);b.dataset.value=String(v);b.onclick=()=>{value.textContent=String(v);b.setAttribute('aria-label',`Zeile ${i+1}, ${j===n?'rechte Seite':s.names[j]}: ${v}. Rechenweg anzeigen`);showOrigin(f,i,j);};td.append(b);tr.append(td);
  });const ratio=el('td','sx-ratio-cell');if(f.ratios){const rb=el('button','',f.ratios[i]===null?'– (a ≤ 0)':String(f.ratios[i]));rb.type='button';rb.setAttribute('aria-label',`Quotient in Zeile ${i+1} erklären`);rb.onclick=()=>showRatio(i);ratio.append(rb);}else ratio.textContent='–';tr.append(ratio);body.append(tr);
 });table.append(body);
 const foot=el('tfoot'),dr=el('tr');const deltaLabel=el('th','','δ = cB·A − c');deltaLabel.colSpan=2;dr.append(deltaLabel);
 for(let j=0;j<=n;j++){const td=el('td');td.dataset.col=String(j);if(f.stable){const b=el('button','',String(C.objective(s)[j]));b.type='button';b.setAttribute('aria-label',j===n?'Zielwert erklären':`δ für ${s.names[j]} erklären`);b.onclick=()=>showDelta(j);td.append(b);}else td.textContent='…';dr.append(td);}dr.append(el('td'));foot.append(dr);table.append(foot);
 $('costs').textContent=(s.phase===1?'Oben steht c für das Hilfsziel w: künstliche Variablen kosten 1, alle anderen 0.':'Oben steht c für das interne Min-Ziel g. '+(model.sense==='max'?'Das Originalziel wird negiert: z. B. aus +3 wird −3. ':'Kein Vorzeichenwechsel nötig. '))+'c sind feste Faktoren vor den Variablen, keine Mengen und kein Zielwert. Links steht cB: derselbe Faktor für die jeweilige Basisvariable. Tippe auf einen Faktor.';
 const sol=C.solution(s);$('result').textContent=!f.stable?'Zwischenzustand: Erst nach allen Zeilenoperationen ist die neue Basislösung ablesbar.':c.kind==='infeasible'?`Unzulässig: min w = ${C.objective(s).at(-1)} > 0. Künstliche Variablen können nicht alle null werden. Kein Originaloptimum.`:c.kind==='unbounded'?'Unbeschränkt: Verbessernde Spalte, aber kein positiver Eintrag für einen Engpass. Kein endlicher Optimalwert.':`Basislösung: ${sol.x.map((x,i)=>`x${i+1} = ${x}`).join(', ')}. ${s.phase===1?`Hilfsziel w = ${C.objective(s).at(-1)}; noch kein Originaloptimum.`:`Interner Wert g = ${sol.internal}; Original f = ${sol.value}. ${model.sense==='max'?`Rückrechnung: f = −g = −(${sol.internal}) = ${sol.value}; die x-Werte bleiben gleich.`:'Kein Vorzeichenwechsel: f = g.'} ${c.kind==='optimal'?'Optimal: alle δ ≤ 0.':'Noch nicht optimal.'}`}`;
 $('basis-details').textContent=s.basis.map((j,i)=>`${roman(i)}: ${s.names[j]} = ${s.rows[i].at(-1)}, cB = ${s.cost[j]}`).join(' · ');
 const metrics=$('metrics');metrics.replaceChildren();metrics.append(el('div','',`Basis: ${s.basis.map(j=>s.names[j]).join(', ')}`),el('strong','',f.stable?(s.phase===1?`Hilfsziel w = ${C.objective(s).at(-1)}`:`Originalziel f = ${sol.value}`):'Zeilenrechnung …'));
 $('practice').hidden=!practiceMode()||!f.stable||c.kind!=='pivot';
 if(!$('practice').hidden){$('column').replaceChildren(new Option('Bitte wählen',''));s.names.forEach((name,j)=>{if(!s.basis.includes(j))$('column').add(new Option(name,String(j)));});$('row').replaceChildren(new Option('Bitte wählen',''));s.rows.forEach((_,i)=>$('row').add(new Option(`${roman(i)}`,String(i))));$('answer').value='';$('feedback').textContent='';$('cell-feedback').textContent='';}
 renderSetup(f);renderNarration(f);renderOperation(f);renderGeometry(f);paint();
 root.querySelectorAll('[data-chapter]').forEach(b=>{const current=b.dataset.chapter===f.chapter;b.classList.toggle('is-active',current);b.setAttribute('aria-pressed',String(current));});
 if(index===frames.length-1&&timer!==null){clearTimeout(timer);timer=null;$('play').textContent='↻ Demo wiederholen';$('play').setAttribute('aria-pressed','false');}
 formatNotation();typesetRules();animateFocus(f);if(f.step&&['normalize','eliminate'].includes(f.kind)&&!practiceMode())animateRows(f);
}
function selectColumn(col){stop();selectedCol=col;const f=frames[index];if(!$('practice').hidden)$('column').value=String(col);paint();if(selectedRow!==null)showOrigin(f,selectedRow,col);else showColumn(col);$('selection').textContent=`Deine Auswahl: Spalte ${f.state.names[col]}. Wähle zusätzlich eine Zeile für die Kreuzungszelle. Die Demo selbst bleibt unverändert.`;}
function selectRow(row){stop();selectedRow=row;if(!$('practice').hidden)$('row').value=String(row);paint();const s=frames[index].state;if(selectedCol!==null)showOrigin(frames[index],row,selectedCol);else showRow(row);$('selection').textContent=`Deine Auswahl: ${roman(row)} (${s.names[s.basis[row]]})${selectedCol!==null?`, Kreuzungswert ${s.rows[row][selectedCol]}`:''}. Die Demo selbst bleibt unverändert.`;}
function paint(){
 const f=frames[index],s=f.state,manual=selectedCol!==null||selectedRow!==null;
 let col=manual?selectedCol:f.col,row=manual?selectedRow:f.row;
 if(!manual&&!['ratio','pivot','normalize','eliminate','basis','recalculate','constraint'].includes(f.kind))row=null;
 if(!manual&&!['column','ratio','pivot','normalize','eliminate','basis','recalculate','unbounded'].includes(f.kind))col=null;
 const table=$('table');table.dataset.selection=manual?'manual':'algorithm';
 table.querySelectorAll('tr').forEach(tr=>{const i=Number(tr.dataset.row);const isBody=tr.dataset.row!==undefined;tr.classList.toggle('sx-row',isBody&&i===row);tr.classList.toggle('sx-working-row',isBody&&f.kind==='eliminate'&&i===f.step.row);tr.classList.toggle('sx-pivot-source',isBody&&f.kind==='eliminate'&&i===f.step.pivotRow);tr.classList.toggle('sx-start-basis',isBody&&f.kind==='start-basis');tr.classList.toggle('sx-constraint-muted',isBody&&f.kind==='constraint'&&i>f.row);
  Array.from(tr.children).forEach((cell,j)=>{cell.classList.toggle('sx-col',col!==null&&col!==undefined&&Number(cell.dataset.col)===col&&cell.dataset.col!==undefined);cell.classList.toggle('sx-pivot',isBody&&row!=null&&col!=null&&i===(f.kind==='eliminate'&&!manual?f.step.pivotRow:row)&&Number(cell.dataset.col)===col&&cell.dataset.col!==undefined);cell.classList.toggle('sx-unit',isBody&&f.kind==='start-basis'&&Number(cell.dataset.col)===s.basis[i]&&cell.dataset.col!==undefined);cell.classList.toggle('sx-cost-highlight',f.kind==='cost'&&j<2);});
 });
 table.querySelectorAll('.sx-cell').forEach(b=>{const label=b.getAttribute('aria-label').replace(/^Pivotelement\. /,'');b.setAttribute('aria-label',(!manual&&b.parentElement.classList.contains('sx-pivot')?'Pivotelement. ':'')+label);});
 table.querySelectorAll('thead .sx-col-select').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.col)===col)));
 table.querySelectorAll('.sx-row-select').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.row)===row)));
 table.querySelector('tfoot').classList.toggle('sx-delta-highlight',['test','delta','recalculate','optimal','infeasible'].includes(f.kind));
 if(inspected)table.querySelector(`tbody tr[data-row="${inspected.i}"] td[data-col="${inspected.j}"]`)?.classList.add('sx-source');
 $('selection-reset').hidden=!manual;
 if(!manual)$('selection').textContent=col!==null&&col!==undefined?`Algorithmusfokus: Spalte ${s.names[col]}${row!==null&&row!==undefined?`, Pivotzeile ${roman(f.kind==='eliminate'?f.step.pivotRow:row)}, Kreuzung ${s.rows[row][col]}`:''}. Blau = Spalte · Orange = Pivotzeile · Ring = Pivot.`:'Tableau erkunden: Zeilenkopf oder Spaltenkopf antippen. Deine Auswahl wird violett markiert.';
}
function renderNarration(f){
 const s=f.state,source=f.source||s,c=C.choice(source),d=C.objective(s),n=s.names.length;
 const titles={model:'Was soll optimiert werden?',conversion:'Nur das Zielvorzeichen ändern',constraint:`Aus Bedingung ${f.row+1} wird eine Zeile`,'start-basis':'Die Basis sichtbar ablesen',cost:'Kosten der Basis zuordnen',delta:'Verbesserung messbar machen',test:'Gibt es noch eine Verbesserung?',column:'Die eintretende Variable wählen',ratio:'Die engste Grenze finden',pivot:'Hier wird umgeformt',normalize:'Aus dem Pivot wird eine 1',eliminate:'Alle anderen Einträge werden 0',basis:'Eine Variable rein, eine raus',recalculate:'Neue Basis, neue δ-Werte','phase-check':'Zulässigkeit erreicht',transition:'Von Phase I nach Phase II',redundant:'Eine überflüssige Gleichung entfernen',optimal:'Optimum erreicht',infeasible:'Keine zulässige Lösung',unbounded:'Keine endliche Grenze'};
 $('tutorial-title').textContent=titles[f.kind]||'Basis bereinigen';$('tutorial-kicker').textContent=f.chapter==='setup'?'TUTORIAL · AUFSTELLUNG':terminal(f)?'TUTORIAL · ERGEBNIS':`TUTORIAL · ${f.chapter==='phase'?'PHASENWECHSEL':'ALGORITHMUS'}`;
 const calc=$('calculation');calc.replaceChildren();let why='',takeaway='';
 const line=(label,value,cls='')=>{const r=el('div','sx-calculation-line '+cls);r.append(el('span','',label),el('strong','',value));calc.append(r);};
 if(f.kind==='model'){why='Das Tableau ist kein Zahlensalat: Jede Zeile steht für eine Grenze, jede Spalte für eine Variable. x-Werte sind Mengen, b sind verfügbare oder geforderte Mengen.';line('Ziel',`${model.sense} ${expr(model.c)}`);line('Variablen',model.c.map((_,j)=>`x${j+1} ≥ 0`).join(', '));takeaway='Lies zuerst das wirtschaftliche Modell, dann die Rechenregeln.';}
 else if(f.kind==='conversion'){why='Die OR-Regel δ > 0 gilt hier für Minimierung. Ein Maximum wird deshalb als Minimum des negativen Ziels gerechnet.';line('Original',`${model.sense} f = ${expr(model.c)}`);line('Intern',`min g = ${expr(model.c.map(v=>model.sense==='max'?q(v).neg():v))}`);line('Rückrechnung',model.sense==='max'?'f_max = −g_min; Beispiel: −(−20) = 20':'f_min = g_min');takeaway='Die optimalen x-Werte bleiben unverändert. Nur der Zielwert wechselt bei Max das Vorzeichen; die Nebenbedingungen bleiben gleich.';}
 else if(f.kind==='constraint'){why=s.normalization.filter(t=>t.startsWith(`Nebenbedingung ${f.row+1}:`)).join(' ');line('Rechte Seite',String(s.rows[f.row].at(-1)));line('Start-Basisvariable',s.names[s.basis[f.row]]);takeaway='Jeder Koeffizient wandert in die gleichnamige Spalte. Schlupf +1, Überschuss −1; künstliche Variablen sichern bei Bedarf die Startbasis.';}
 else if(f.kind==='start-basis'){why='In jeder Basisspalte steht genau eine 1 und sonst 0. Setzen wir alle Nichtbasisvariablen auf 0, bleiben die Basiswerte direkt rechts stehen.';s.basis.forEach((j,i)=>line(`${roman(i)} · ${s.names[j]}`,String(s.rows[i].at(-1))));takeaway=s.phase===1?'Künstliche Variablen machen nur den Rechenstart möglich; Phase I muss sie auf 0 bringen.':'Die Schlupfwerte zeigen die anfänglich ungenutzten Kapazitäten.';}
 else if(f.kind==='cost'){why=s.phase===1?'In Phase I kosten künstliche Variablen 1; alle anderen 0. So misst w die Summe der künstlichen Restmengen.':'cB kommt aus der Kostenzeile c: Suche die aktuelle Basisvariable und übernimm ihren Zielkoeffizienten.';s.basis.forEach((j,i)=>line(`${roman(i)} · c(${s.names[j]})`,String(s.cost[j])));takeaway='cB ist kein zusätzlicher frei gewählter Wert, sondern gehört zur jeweiligen Basisvariable.';}
 else if(['delta','test','column','recalculate'].includes(f.kind)){
  why='Bei δj > 0 senkt eine Erhöhung von xj um t das Min-Ziel um δj·t. Basisvariablen haben δ = 0. Die Automatik nutzt Bland, nicht zwingend das größte δ.';
  s.names.forEach((name,j)=>{if(!s.basis.includes(j))line(`δ(${name})`,`${d[j]} ${d[j].cmp(0)>0?'→ verbessert':d[j].cmp(0)===0?'→ neutral':'→ verbessert nicht'}`,j===f.col?'is-selected':'');});
  if(f.col!==undefined)line('Ausgewählt',s.names[f.col]);takeaway='δ = Σ cB·a − c. Tippe unten im Tableau auf einen δ-Wert für die vollständige Summe.';
 }
 else if(['ratio','pivot'].includes(f.kind)){
  why='Mit jedem Anstieg der eintretenden Variable schrumpfen die Basiswerte um a·t. Der kleinste Quotient b/a verhindert, dass ein Basiswert negativ wird. a ≤ 0 liefert keine obere Grenze.';
  source.rows.forEach((r,i)=>{const b=el('button','sx-ratio-card'+(i===f.row?' is-winner':''));b.type='button';b.setAttribute('aria-label',`Quotient Zeile ${i+1} anzeigen`);b.append(el('span','',`${roman(i)} · ${source.names[source.basis[i]]}`),el('strong','',r[f.col].cmp(0)>0?`${r.at(-1)} ÷ ${r[f.col]} = ${f.ratios[i]}`:`a = ${r[f.col]} ≤ 0 · entfällt`),el('span','',i===f.row?'✓ kleinster Quotient · verlässt die Basis':''));b.onclick=()=>selectRow(i);calc.append(b);});
  takeaway=`Pivot: ${roman(f.row)} × ${s.names[f.col]} = ${source.rows[f.row][f.col]}. Bei Quotientengleichstand entscheidet der kleinere Basisvariablenindex.`;
 }
 else if(f.kind==='normalize'){why='Die neue Basisspalte muss eine Einheitsvektorspalte werden. Dafür teilen wir wirklich jeden Wert der Pivotzeile durch das Pivotelement – auch b.';line('Operation',f.step.text);line('Pivotelement vorher',String(f.step.before.rows[f.step.row][f.step.col]));line('Pivotelement nachher','1');takeaway='Nur die Pivotzeile ändert sich. Wähle eine ihrer Zellen für die einzelne Bruchrechnung.';}
 else if(f.kind==='eliminate'){why='Die neue Variable darf in keiner anderen Basisgleichung mehr vorkommen. Wir ziehen ein passendes Vielfaches der bereits normierten Pivotzeile ab.';line('Operation',f.step.text);line('Faktor = alter Spaltenwert',String(f.step.factor));line('Ziel in der Pivotspalte',`${f.step.factor} − (${f.step.factor}) × 1 = 0`);takeaway=f.step.factor.cmp(0)===0?'Der Faktor ist 0: Diese Zeile bleibt unverändert. Auch das gehört zum Algorithmus.':'Die Pivotzeile bleibt stehen. Nur die orange Arbeitszeile wird ersetzt; δ folgt erst nach dem Basiswechsel.';}
 else if(f.kind==='basis'){const st=f.step;why='Die Eintrittsspalte ist jetzt ein Einheitsvektor. Deshalb ersetzt die eintretende Variable die bisherige Basisvariable dieser Zeile.';line('Verlässt',st.before.names[st.before.basis[st.row]]);line('Tritt ein',s.names[st.col]);line('Neuer Basiswert',String(s.rows[st.row].at(-1)));takeaway='Die Gleichungsmenge bleibt gleich. Wir lesen jetzt eine andere Basislösung ab und übernehmen ihre Kosten cB.';}
 else if(f.kind==='phase-check'){why='Die Summe nichtnegativer künstlicher Variablen ist 0. Damit ist jede davon 0; das ursprüngliche Gleichungssystem besitzt eine zulässige Lösung.';line('Hilfsziel w','0');takeaway='Eine künstliche Variable kann trotz Wert 0 noch Basisvariable sein. Diese Basis wird vor Phase II bereinigt.';}
 else if(f.kind==='redundant'){why='Nach der Bereinigung enthält diese Gleichung keine neue Information mehr: 0 = 0. Sie darf entfernt werden, damit keine künstliche Basisvariable zurückbleibt.';line('Verbleibende Zeilen',String(s.rows.length));takeaway='Eine redundante Gleichung bedeutet nicht, dass das ganze Modell unzulässig ist.';}
 else if(f.kind==='transition'){why='Phase I hat nur die Zulässigkeit gesucht. Jetzt verschwinden die künstlichen Spalten; das ursprüngliche wirtschaftliche Ziel wird eingesetzt.';line('Phase','I → II');line('Künstliche Spalten',`${f.source.art.length} → 0`);line('Neue Kosten',s.cost.map(String).join(', '));takeaway='Nicht einfach mit den Phase-I-δ-Werten weiterrechnen: cB und δ werden mit den Originalkosten neu aufgebaut.';}
 else if(f.kind==='optimal'){why='Alle Nichtbasis-δ sind nichtpositiv. Keine zulässige Eintrittsrichtung verbessert das Minimierungsziel. Die Nichtbasisvariablen sind 0, die Basiswerte stehen in b.';const sol=C.solution(s);sol.x.forEach((v,j)=>line(`x${j+1}`,String(v)));line('Interner Min-Wert g',String(sol.internal));line('Originalziel f',String(sol.value),'is-selected');line('Rückrechnung',model.sense==='max'?`f_max = −g_min = −(${sol.internal}) = ${sol.value}; x bleibt unverändert.`:'f_min = g_min; kein Vorzeichenwechsel.');takeaway=s.names.some((_,j)=>!s.basis.includes(j)&&d[j].cmp(0)===0)?'Es gibt ein Nichtbasis-δ = 0. Ein zulässiger positiver Schritt kann zu einem weiteren optimalen Punkt führen.':(model.sense==='max'?'Bei Max gilt f_max = −g_min. Der Mengenvektor bleibt unverändert.':'Bei Min gilt f_min = g_min; kein Vorzeichenwechsel.');}
 else if(f.kind==='infeasible'){why='Selbst im Minimum bleibt künstliche Restmenge übrig. Die Originalbedingungen können daher nicht gleichzeitig erfüllt werden.';line('min w',String(d.at(-1)));line('Schluss','Originalproblem unzulässig');takeaway='Es gibt keinen Originaloptimalwert. Nicht mit Phase II fortfahren.';}
 else if(f.kind==='unbounded'){why='Das Ziel lässt sich verbessern, aber in der Eintrittsspalte ist kein a > 0 vorhanden. Keine Basisvariable erreicht beim Erhöhen ihre Nullgrenze.';line('Verbessernde Spalte',s.names[c.col]);line('Obere Schrittgrenze','keine');takeaway='Das Modell hat keinen endlichen Optimalwert. Prüfe wirtschaftlich, ob eine Kapazitäts- oder Absatzgrenze fehlt.';}
 if(['delta','recalculate'].includes(f.kind)){s.names.forEach((name,j)=>line(`δ(${name})`,`${s.rows.map((r,i)=>`(${s.cost[s.basis[i]]}) × (${r[j]})`).join(' + ')} − (${s.cost[j]}) = ${d[j]}`));line(s.phase===1?'Hilfsziel w':'Interner Zielwert g',`${s.rows.map((r,i)=>`(${s.cost[s.basis[i]]}) × (${r.at(-1)})`).join(' + ')} = ${d.at(-1)}`);}
 if(['delta','test','column','recalculate'].includes(f.kind))calc.prepend(mathRule(String.raw`\delta_j=\sum_i c_{B_i}a_{ij}-c_j`,'δj = Σ cB·a − c'));
 $('why').textContent=why;$('takeaway').textContent=takeaway;
 $('origin').textContent='Zahl antippen → vollständige Zellrechnung. δ antippen → Kosten-Summe. Die farbige Auswahl erklärt den Algorithmus, verändert aber nicht die Demo.';
}
// Each inspection owns its source marks; algorithm colours remain unchanged.
function clearInspection(){
 $('table').querySelectorAll('.sx-inspect-source,.sx-inspect-result').forEach(e=>e.classList.remove('sx-inspect-source','sx-inspect-result'));
 $('flow').replaceChildren();
}
function mark(selector,result=false){$('table').querySelectorAll(selector).forEach(e=>e.classList.add(result?'sx-inspect-result':'sx-inspect-source'));}
function explain(text){clearInspection();$('origin').textContent=text;}
function finishInspection(){formatNotation();typesetRules();}
function showCost(j,row=null){
 stop();const s=frames[index].state,name=s.names[j],v=s.cost[j];
 explain(`c(${name}) = ${v}: Das ist der Faktor vor ${name} im aktuellen ${s.phase===1?'Hilfsziel w':'Min-Ziel g'}, nicht die Menge von ${name}. ${s.phase===1?'Künstliche Variablen erhalten 1, alle anderen 0; wir wollen die künstliche Restmenge auf null senken.':j<model.c.length?`Im Originalziel steht ${model.c[j]}. ${model.sense==='max'?`Für die interne Minimierung: −(${model.c[j]}) = ${v}.`:'Bei Minimierung bleibt dieser Faktor unverändert.'}`:'Diese Zusatzvariable kommt im Originalziel nicht vor; ihr Faktor ist deshalb 0.'} ${row===null?'cB links übernimmt genau diese Faktoren für die aktuellen Basisvariablen.':`In ${roman(row)} ist ${name} Basisvariable. Deshalb kopieren wir ${v} aus der oberen Zielzeile nach links zu cB.`}`);
 mark(`thead [data-cost="${j}"]`);if(row!==null)mark(`tbody tr[data-row="${row}"] .sx-cb`,true);finishInspection();
}
function showColumn(j){
 const s=frames[index].state;
 explain(`Spalte ${s.names[j]}: Lies sie von oben nach unten. Oben steht ihr Zielfunktionsfaktor c = ${s.cost[j]}. Die Zahlen im Körper gehören zu den aktuellen Gleichungen, unten steht der Verbesserungswert δ. Das sind unterschiedliche Größen, nicht alles Werte von ${s.names[j]}. Wähle eine Zeile dazu: Unter dem Tableau erscheint dann die Rechnung der Kreuzungszelle.`);finishInspection();
}
function showRow(i){
 const s=frames[index].state;
 explain(`${roman(i)} ist eine Gleichung: ${s.rows[i].slice(0,-1).map((v,j)=>`(${v})·${s.names[j]}`).join(' + ')} = ${s.rows[i].at(-1)}. Die Einheitsvektorspalte ${s.names[s.basis[i]]} gehört zu dieser Zeile; cB = ${s.cost[s.basis[i]]} ist ihr Zielfunktionsfaktor. Rechts steht b = ${s.rows[i].at(-1)}. ${frames[index].stable?'Wenn alle Nichtbasisvariablen null sind, ist b der aktuelle Wert dieser Basisvariable.':'Die Zeilenrechnung läuft noch; die neue Basislösung lesen wir erst nach Abschluss aller Zeilenoperationen ab.'}`);finishInspection();
}
function showRatio(i){
 stop();const f=frames[index],s=f.source||f.state,j=f.col;if(j===undefined)return;
 const a=s.rows[i][j],b=s.rows[i].at(-1);
 explain(`Engpass in ${roman(i)}: Wie weit darf ${s.names[j]} steigen, bevor die bisherige Basisvariable null wird? ${a.cmp(0)>0?`Rechte Seite ÷ positiver Spaltenwert: ${b} ÷ ${a} = ${b.div(a)}. Vergleiche mit allen anderen zulässigen Quotienten; der kleinste begrenzt den Schritt.`:`Der Spaltenwert ${a} ist nicht positiv. Diese Zeile begrenzt den Anstieg nicht; hier wird kein zulässiger Quotient gebildet.`}`);
 mark(`tbody tr[data-row="${i}"] td[data-col="${j}"],tbody tr[data-row="${i}"] td[data-col="${s.names.length}"]`);mark(`tbody tr[data-row="${i}"] .sx-ratio-cell`,true);finishInspection();
}
function showDelta(j){
 stop();const f=frames[index],s=f.state,n=s.names.length;clearInspection();
 $('origin').textContent=(j===n?'Zielwert: Multipliziere die Basiskosten links mit den rechten Seiten und addiere alles.':'δ ist ein Verbesserungsanzeiger, kein Mengenwert. Multipliziere je Zeile die Basiskosten links mit dem Eintrag dieser Spalte. Addiere die Produkte und ziehe dann den Zielfunktionsfaktor ganz oben ab.')+' Markierte Felder = Eingaben; doppelt umrandetes Feld = Ergebnis. Die nummerierten Rechenschritte kannst du einzeln antippen.';
 const list=el('ol','sx-inspection-steps');let total=q(0);
 const add=(text,action)=>{const li=el('li'),b=el('button','',text);b.type='button';b.onclick=()=>{clearInspectionMarks();action();};li.append(b);list.append(li);action();};
 s.rows.forEach((r,i)=>{const cb=s.cost[s.basis[i]],product=cb.mul(r[j]);total=total.add(product);add(`${roman(i)}: ${cb} × ${r[j]} = ${product}. Bisherige Summe: ${total}.`,()=>mark(`tbody tr[data-row="${i}"] .sx-cb,tbody tr[data-row="${i}"] td[data-col="${j}"]`));});
 const sum=total;if(j<n)add(`Zielkoeffizient abziehen: ${sum} − (${s.cost[j]}) = ${C.objective(s)[j]}.`,()=>mark(`thead [data-cost="${j}"]`));
 $('flow').append(list,el('strong','',`${j===n?'Zielwert':'δ('+s.names[j]+')'} = ${C.objective(s)[j]}`));
 mark(`tfoot td[data-col="${j}"]`,true);finishInspection();
}
function clearInspectionMarks(){$('table').querySelectorAll('.sx-inspect-source').forEach(e=>e.classList.remove('sx-inspect-source'));}
// Find the last actual operation even after advancing to basis/decision frames.
function cellHistory(f,i,j){
 let row=i;const name=f.state.names[j],rhs=j===f.state.names.length;
 for(let t=frames.indexOf(f);t>=0;t--){const past=frames[t],st=past.step;
  if(past.kind==='redundant'&&st?.row!==undefined&&row>=st.row){row++;continue;}
  const col=rhs?past.state.names.length:past.state.names.indexOf(name);
  if(col<0||!past.state.rows[row])continue;
  if(st&&['normalize','eliminate'].includes(st.kind)&&st.row===row)return {frame:past,row,col};
 }
 return {initialRow:row};
}
function showOrigin(f,i,j){
 stop();(f.revealed??=new Set()).add(`${i}:${j}`);inspected={i,j};
 if(i===f.step?.row)$('row-machine').querySelectorAll('.sx-new-vector .sx-chip strong')[j]?.replaceChildren(String(f.state.rows[i][j]));
 paint();clearInspection();const s=f.state,n=s.names.length,value=s.rows[i][j],name=j===n?'b':s.names[j];
 const meaning=j===n?`Rechte Seite b in ${roman(i)}: ${value}. ${f.stable?'Bei Nichtbasisvariablen = 0 ist dies der Wert der aktuellen Basisvariable.':'Noch ein Zwischenwert; die neue Basislösung steht erst nach allen Zeilenoperationen fest.'}`:`Eintrag in ${roman(i)}, Spalte ${name}: ${value}. Er ist der Faktor vor ${name} in dieser Gleichung, nicht die aktuelle Menge und nicht ihr Zielfunktionsfaktor c.`;
 $('origin').textContent=meaning;mark(`tbody tr[data-row="${i}"] td[data-col="${j}"]`,true);
 const history=cellHistory(f,i,j),box=$('flow');
 if(!history.frame){
  const initial=frames[0].state,col=j===n?initial.names.length:initial.names.indexOf(name),originalRow=history.initialRow;
  box.append(el('p','',`Aus der Aufstellung übernommen: ${col>=0&&initial.rows[originalRow]?initial.rows[originalRow][col]:value}. Die Startzeilen entstehen aus den Nebenbedingungen: rechte Seite nach b; Faktoren in die passende Variablenspalte; Schlupf +1, Überschuss −1 und bei Bedarf künstliche Variable +1. Bei negativer rechter Seite wird zuerst die ganze Bedingung mit −1 multipliziert. Seitdem wurde diese Zelle nicht neu berechnet.`));finishInspection();return;
 }
 const {frame:past,row,col}=history,st=past.step,old=st.before.rows[row][col],factor=st.kind==='normalize'?st.before.rows[row][st.col]:st.factor;
 $('origin').append(' '+formula(past,row,col));
 const note=el('p','',`${past===f?'Aktuelle Rechnung':'Herkunft aus Schritt '+(frames.indexOf(past)+1)}: ${formula(past,row,col)}. Die folgenden Karten zeigen die damaligen Ausgangswerte, nicht etwa neue Eingaben.`);box.append(note);
 const steps=el('ol','sx-inspection-steps');const line=text=>{const li=el('li','',text);steps.append(li);};
 if(st.kind==='normalize'){
  line(`Alter Zellwert: ${old}. Pivotelement in ${roman(row)}, Spalte ${past.state.names[st.col]}: ${factor}.`);
  line(`Teilen: ${old} ÷ (${factor}) = ${value}. Genau so wird jede Zelle der Pivotzeile geteilt, auch b.`);
 }else{
  const pivotValue=st.before.rows[st.pivotRow][col],product=factor.mul(pivotValue);
  line(`Alter Zellwert in ${roman(row)}: ${old}. Faktor aus der Pivotspalte derselben alten Zeile: ${factor}.`);
  line(`Gleiche Spalte der normierten Pivotzeile ${roman(st.pivotRow)}: ${pivotValue}. Erst multiplizieren: (${factor}) × (${pivotValue}) = ${product}.`);
  line(`Dann abziehen: ${old} − (${product}) = ${value}. Die Pivotzeile selbst bleibt unverändert.`);
  const pivotRow=s.rows.length===past.state.rows.length?st.pivotRow:null;
  if(pivotRow!==null&&s.rows[pivotRow][j].cmp(pivotValue)===0)mark(`tbody tr[data-row="${pivotRow}"] td[data-col="${j}"]`);
 }
 box.append(steps);
 const rule=st.kind==='normalize'?`\\frac{${texQ(old)}}{${texQ(factor)}}=${texQ(value)}`:`${texQ(old)}-\\left(${texQ(factor)}\\right)\\cdot\\left(${texQ(st.before.rows[st.pivotRow][col])}\\right)=${texQ(value)}`;
 $('origin').append(mathRule(rule,formula(past,row,col)));finishInspection();
}
function renderOperation(f){
 const st=f.step,active=st&&['normalize','eliminate'].includes(st.kind);$('operation').hidden=!active||!practiceMode();$('operation-visual').hidden=!active;$('flow').replaceChildren();
 if(!active)return;
 const s=f.state;$('operation-label').textContent=`${st.text}: Berechne ${s.names[0]} und b in ${roman(st.row)} selbst.`;$('op-a').dataset.expected=String(s.rows[st.row][0]);$('op-b').dataset.expected=String(s.rows[st.row].at(-1));$('op-a').value='';$('op-b').value='';$('op-feedback').textContent='';
 const board=$('row-machine');board.replaceChildren();const names=[...s.names,'b'];
 const lane=(title,values,cls)=>{const row=el('div','sx-vector '+cls);row.append(el('strong','sx-vector-label',title));values.forEach((v,j)=>{const chip=el('button','sx-chip');chip.type='button';chip.append(el('small','',names[j]),el('strong','',String(v)));chip.onclick=()=>{const button=$('table').querySelector(`tbody tr[data-row="${st.row}"] td[data-col="${j}"] .sx-value`);if(button)button.textContent=String(s.rows[st.row][j]);showOrigin(f,st.row,j);};row.append(chip);});board.append(row);};
 lane(`Schritt 1 – Ausgangszeile ${roman(st.row)}`,st.before.rows[st.row],'sx-old-vector');
 if(st.kind==='normalize')board.append(el('p','sx-machine-rule',`Schritt 2 – Pivotzeile selbst; alle Zellen ÷ ${st.before.rows[st.row][st.col]} ↓`));
 else{board.append(el('p','sx-machine-rule',`− (${st.factor}) × normierte Pivotzeile ${roman(st.pivotRow)}`));lane(`Schritt 2 – normierte Pivotzeile ${roman(st.pivotRow)} · Faktor ${st.factor}`, st.before.rows[st.pivotRow],'sx-pivot-vector');board.append(el('p','sx-machine-rule','↓ Spaltenweise verrechnen ↓'));}
 const calculations=el('div','sx-column-calculations');calculations.append(el('strong','','Schritt 3 – Rechnung je Spalte (einschließlich b)'));names.forEach((name,j)=>{const a=st.before.rows[st.row][j];const rule=st.kind==='normalize'?`${a} ÷ (${st.before.rows[st.row][st.col]})`:`${a} − (${st.factor}) × (${st.before.rows[st.pivotRow][j]})`;calculations.append(el('div','',`${name}: ${rule}${practiceMode()?' = ?':` = ${s.rows[st.row][j]}`}`));});board.append(calculations);
 lane(`Schritt 4 – Ergebnis → ${roman(st.row)}`,s.rows[st.row].map((v,j)=>practiceMode()&&!f.revealed?.has(`${st.row}:${j}`)?'?':v),'sx-new-vector');
 const rule=st.kind==='normalize'?`${roman(st.row)} ÷ (${st.before.rows[st.row][st.col]}) → ${roman(st.row)}`:`${roman(st.row)} − (${st.factor}) · ${roman(st.pivotRow)} → ${roman(st.row)}`;
 $('operation-formula').textContent=rule+' · einschließlich rechter Seite b';board.prepend(el('p','sx-machine-rule',st.kind==='normalize'?`Zielzeile ${roman(st.row)}: Durch das Pivotelement teilen, damit dort 1 steht.`:`${rule}. Ziel: ${roman(st.row)}; Quelle: normierte Zeile ${roman(st.pivotRow)}; Faktor: ${st.factor}. ${st.factor.cmp(0)===0?'Schon 0: keine zusätzliche Zeilenoperation nötig; die Zeile bleibt unverändert.':'Das Ergebnis ersetzt nur die Zielzeile.'}`));
 const row=roman(st.row),pivot=texQ(st.before.rows[st.row][st.col]);
 const tex=st.kind==='normalize'?`${row}^{\\mathrm{neu}}=\\frac{${row}^{\\mathrm{alt}}}{${pivot}}`:`${row}^{\\mathrm{neu}}=${row}^{\\mathrm{alt}}-\\left(${texQ(st.factor)}\\right)\\cdot ${roman(st.pivotRow)}^{\\mathrm{neu}}`;
 $('operation-formula').append(mathRule(tex,st.text));

 if(!practiceMode()){const j=st.col;const old=st.before.rows[st.row][j];const terms=st.kind==='normalize'?[`Altzelle ${old}`,`÷ Pivot ${old}`,`Neuzelle ${s.rows[st.row][j]}`]:[`Altzelle ${old}`,`− Faktor ${st.factor} × Pivotzeile 1`,`Neuzelle ${s.rows[st.row][j]}`];terms.forEach(t=>$('flow').append(el('span','',t)));$('origin').textContent=formula(f,st.row,j);}
}
function animateFocus(f){
 if(!motion())return;
 const selectors={model:'.sx-equation',conversion:'.sx-equation.is-active',constraint:'.sx-equation.is-active, #sx-table .sx-row>*','start-basis':'#sx-table .sx-unit',cost:'#sx-table .sx-cost-highlight',delta:'#sx-table tfoot>*',test:'#sx-table tfoot td',column:'#sx-table .sx-col',ratio:'.sx-ratio-card',pivot:'#sx-table .sx-pivot',basis:'#sx-table .sx-row th',recalculate:'#sx-table tfoot td',transition:'#sx-table thead th',optimal:'.sx-calculation-line'};
 const selector=selectors[f.kind];if(!selector)return;
 root.querySelectorAll(selector).forEach((node,i)=>node.animate([{opacity:.2,transform:f.kind==='pivot'?'scale(1.12)':'translateY(6px)'},{opacity:1,transform:'none'}],{duration:650,delay:Math.min(i*65,400),fill:'backwards'}));
}
function animateRows(f){
 const st=f.step,wrap=$('table-wrap'),rect=wrap.getBoundingClientRect(),rows=$('table').querySelectorAll('tbody tr');
 const target=rows[st.row];if(!target)return;
 target.querySelectorAll('td[data-col]').forEach((td,j)=>{
  td.classList.add('sx-destination');const sourceCell=rows[st.kind==='eliminate'?st.pivotRow:st.row].querySelector(`td[data-col="${j}"]`);sourceCell.classList.add('sx-operand');
  const dest=td.getBoundingClientRect(),source=rows[st.kind==='eliminate'?st.pivotRow:st.row].querySelector(`td[data-col="${j}"]`).getBoundingClientRect();
  if(!motion())return;
  const flight=el('span','sx-flight',st.kind==='eliminate'?`− (${st.factor}) × ${st.before.rows[st.pivotRow][j]}`:`÷ ${st.before.rows[st.row][st.col]}`);
  flight.setAttribute('aria-hidden','true');flight.style.left=`${dest.left-rect.left+wrap.scrollLeft}px`;flight.style.top=`${dest.top-rect.top+wrap.scrollTop}px`;flight.style.width=`${dest.width}px`;wrap.append(flight);
  const a=flight.animate([{opacity:0,transform:`translateY(${source.top-dest.top-20}px) scale(.85)`},{opacity:1,offset:.25},{opacity:.95,offset:.7,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(10px) scale(.9)'}],{duration:Math.min(1100,Number($('speed').value)-450),delay:Math.min(j*55,250),fill:'both'});a.onfinish=()=>flight.remove();
 });
 if(!motion())return;
 $('row-machine').querySelectorAll('.sx-new-vector .sx-chip').forEach((chip,j)=>chip.animate([{opacity:.15,transform:'translateY(-18px)'},{opacity:1,transform:'none'}],{duration:600,delay:Math.min(j*55,250),fill:'backwards'}));
}
const setupDraft=new Map();
function renderSetup(f){
 const setup=$('setup-fields');setup.replaceChildren();const s=frames[0].state;
 $('setup').hidden=f.chapter!=='setup'||!practiceMode();if($('setup').hidden)return;
 const input=(label,value,text=false)=>{const e=el('input');e.type='text';e.size=text?5:3;e.autocomplete='off';e.spellcheck=false;e.setAttribute('aria-label',label);e.dataset.expected=String(value);if(text)e.dataset.text='true';else e.inputMode='text';e.placeholder='…';e.value=setupDraft.get(label)||'';e.oninput=()=>{setupDraft.set(label,e.value);e.removeAttribute('aria-invalid');};return e;};
 const table=el('table');table.id='sx-setup-table';table.append(el('caption','',`Dein Starttableau · Phase ${s.phase} · ${s.phase===1?'Hilfsziel w':'Min-Ziel g'} · δ = cB·A − c`));
 const head=el('thead'),cost=el('tr','sx-objective-row');const costTitle=el('th','',s.phase===1?'c · Hilfsziel w':'c · Min-Ziel g');costTitle.colSpan=2;cost.append(costTitle);
 s.cost.forEach((v,j)=>{const cell=el('th');cell.append(input(`Kosten c(${s.names[j]})`,v));cost.append(cell);});cost.append(el('td','','–'));head.append(cost);
 const headers=el('tr');['Zeile','cB',...s.names,'b'].forEach(name=>{const cell=el('th','',name);cell.scope='col';headers.append(cell);});head.append(headers);table.append(head);
 const body=el('tbody');s.rows.forEach((r,i)=>{const row=el('tr'),cb=el('td'),basis=el('th');basis.scope='row';cb.append(input(`Basiskosten ${roman(i)}`,s.cost[s.basis[i]]));basis.append(input(`Basis ${roman(i)}`,s.names[s.basis[i]],true));row.append(el('th','sx-setup-roman',roman(i)),cb);r.forEach((v,j)=>{const cell=el('td');cell.append(input(`${roman(i)}, ${j===s.names.length?'b':s.names[j]}`,v));row.append(cell);});body.append(row);});table.append(body);
 const foot=el('tfoot'),delta=el('tr');const deltaTitle=el('th','','δ = cB·A − c');deltaTitle.colSpan=2;delta.append(deltaTitle);C.objective(s).forEach((v,j)=>{const cell=el('td');cell.append(input(j===s.names.length?'Zielwert':`δ(${s.names[j]})`,v));delta.append(cell);});foot.append(delta);table.append(foot);setup.append(table);formatNotation(setup);
}
$('selection-reset').onclick=()=>{selectedCol=null;selectedRow=null;inspected=null;clearInspection();paint();$('origin').textContent='Tippe eine Zahl oder einen Kopf an, um Bedeutung und Rechenweg zu sehen.';};
$('check').onclick=()=>{const s=frames[index].state,col=Number($('column').value),row=Number($('row').value);if($('column').value===''||$('row').value===''){$('feedback').textContent='Wähle zuerst eine Spalte und eine Zeile.';return;}try{C.pivot(s,row,col);selectedCol=col;selectedRow=row;paint();$('feedback').textContent=`Richtig: ${s.names[col]} verbessert das Min-Ziel und ${roman(row)} erfüllt den Quotiententest. Berechne nun die neue rechte Seite dieser Pivotzeile.`;}catch(e){$('feedback').textContent=s.basis.includes(col)||C.objective(s)[col].cmp(0)<=0?'Noch nicht: Eine eintretende Nichtbasisvariable braucht δ > 0.':'Noch nicht: Nutze nur a > 0 und wähle den kleinsten Quotienten b/a; null ist erlaubt.';}};
$('check-cell').onclick=()=>{const s=frames[index].state;if(selectedCol===null||$('column').value===''||$('row').value===''){$('cell-feedback').textContent='Prüfe zunächst eine zulässige Pivotwahl.';return;}try{const col=Number($('column').value),row=Number($('row').value);C.pivot(s,row,col);const target=s.rows[row].at(-1).div(s.rows[row][col]);$('cell-feedback').textContent=q($('answer').value).cmp(target)===0?'Richtig: Die gesamte Pivotzeile wird durch das Pivotelement geteilt.':'Noch nicht: Neue rechte Seite = alte rechte Seite / Pivotelement. Die Lösung bleibt verborgen.';}catch(e){$('cell-feedback').textContent='Prüfe Pivotwahl und Zahleneingabe (z. B. 3/2 oder 1,5).';}};
$('hint').onclick=()=>{$('feedback').textContent='Suche eine Nichtbasisspalte mit δ > 0. Teile dann b durch jeden positiven Eintrag dieser Spalte. Der kleinste Quotient begrenzt den zulässigen Anstieg.';};
$('column').onchange=()=>{stop();selectedCol=$('column').value===''?null:Number($('column').value);paint();$('feedback').textContent='Auswahl geändert – erneut prüfen.';};
$('row').onchange=()=>{stop();selectedRow=$('row').value===''?null:Number($('row').value);paint();$('feedback').textContent='Auswahl geändert – erneut prüfen.';};
$('case').onchange=load;$('reset').onclick=load;$('back').onclick=()=>go(index-1);$('next').onclick=()=>go(index+1);
$('mode').onchange=()=>{stop();training=null;selectedCol=null;selectedRow=null;inspected=null;render();};
$('timeline').oninput=()=>go(Number($('timeline').value));
root.querySelectorAll('[data-chapter]').forEach(b=>b.onclick=()=>{const i=frames.findIndex(f=>f.chapter===b.dataset.chapter);if(i>=0)go(i);});
$('replay-step').onclick=()=>{stop();render();};
$('play').onclick=()=>{
 if(timer!==null){stop();return;}if(index===frames.length-1){index=0;render();}
 const tick=()=>{next();if(index<frames.length-1){timer=setTimeout(tick,Number($('speed').value));$('play').textContent='Ⅱ Pause';$('play').setAttribute('aria-pressed','true');}else stop();};
 timer=setTimeout(tick,Number($('speed').value));$('play').textContent='Ⅱ Pause';$('play').setAttribute('aria-pressed','true');
};

$('speed').onchange=()=>{if(timer!==null){stop();$('play').click();}};
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});

function renderGeometry(f){const s=f.state; const geo=$('geometry');geo.replaceChildren();if(model.c.length!==2||!f.stable)return;
 const num=v=>Number(q(v).n)/Number(q(v).d);const sol=C.solution(s),x=sol.x.map(num),bound=Math.max(5,...model.constraints.map(k=>Math.abs(num(k.b))),...x.map(Math.abs))*1.15;
 const pts=[];for(let i=0;i<=30;i++)for(let j=0;j<=30;j++){const a=i*bound/30,b=j*bound/30;if(model.constraints.every(k=>{const z=num(k.a[0])*a+num(k.a[1])*b-num(k.b);return k.op==='<='?z<=1e-8:k.op==='>='?z>=-1e-8:Math.abs(z)<bound/60;}))pts.push(`<circle cx="${30+a/bound*250}" cy="${280-b/bound*250}" r="2" fill="currentColor" opacity=".18"/>`);}
 geo.innerHTML=`<svg viewBox="0 0 330 310" role="img" aria-label="Zulässige Rasterpunkte und aktuelle Basislösung; Raster ist nur eine Anschauung, kein exakter Lösungsnachweis"><path d="M30 15V280H310" fill="none" stroke="currentColor"/>${pts.join('')}<circle cx="${30+x[0]/bound*250}" cy="${280-x[1]/bound*250}" r="6" fill="none" stroke="currentColor" stroke-width="3"/><text x="290" y="300" fill="currentColor">x1</text><text x="5" y="20" fill="currentColor">x2</text></svg><p>Raster = zulässige Punkte (nur Anschauung); Ring = aktuelle Basislösung (${sol.x.join(', ')}). Achsen von 0 bis ${bound.toFixed(1)}. Phase I kann außerhalb des Originalbereichs starten; bei Gleichheiten ist das Raster nur näherungsweise sichtbar.</p>`;
}
function checkInputs(inputs,out){let wrong=0,empty=0;inputs.forEach(input=>{try{if(!input.value.trim()){empty++;return;}const ok=input.dataset.text?input.value.trim()===input.dataset.expected:q(input.value).cmp(input.dataset.expected)===0;input.setAttribute('aria-invalid',String(!ok));if(!ok)wrong++;}catch(e){wrong++;}});out.textContent=empty?`Noch ${empty} Felder ausfüllen.`:wrong?`${wrong} Werte noch nicht richtig. Prüfe Vorzeichen, Einheitsbasis und δ = Σ cB·a − c.`:'Richtig: Alle eingegebenen Werte stimmen exakt.';}
const extra=document.createElement('section');extra.innerHTML=`
<details><summary>Eigene Modelle eingeben</summary><p>1–6 nichtnegative kontinuierliche Variablen, 1–8 Bedingungen. Kosten durch Leerzeichen trennen; jede Bedingung: Koeffizienten, dann &lt;=, &gt;= oder =, dann rechte Seite. Brüche und Dezimalkomma erlaubt. Beispiel: 1 1 &lt;= 4. Maximal Betrag 10000, Nenner 10000, 12 Zeichen je Zahl; keine freien oder ganzzahligen Variablen.</p><label>Ziel <select id="sx-sense"><option>max</option><option>min</option></select></label><label>Kosten <input id="sx-custom-c" value="3 2"></label><label>Nebenbedingungen <textarea id="sx-custom-rows" rows="4">1 1 &lt;= 4\n1 0 &lt;= 2\n0 1 &lt;= 3</textarea></label><button id="sx-custom-load" type="button">Eigenes Modell starten</button><p id="sx-custom-feedback" aria-live="polite"></p></details>
<details id="sx-setup"><summary>Starttableau selbst aufstellen</summary><p>Trage dein Starttableau direkt in die Zellen ein – wie in der Demo: Zielkoeffizienten oben, Basiskosten links, rechte Seiten unter b. Bei Phase I gelten zunächst die Kosten des Hilfsziels. Brüche wie 1/2 sind erlaubt.</p><div id="sx-setup-fields" class="sx-table-wrap" tabindex="0" role="region" aria-label="Starttableau zum Ausfüllen, horizontal scrollbar"></div><button id="sx-setup-check" type="button">Aufstellung prüfen</button><p id="sx-setup-feedback" aria-live="polite"></p></details>
<fieldset id="sx-operation" hidden><legend>Zeilenrechnung selbst ausführen</legend><p id="sx-operation-label"></p><label>Neuer x1-Koeffizient <input id="sx-op-a"></label><label>Neue rechte Seite <input id="sx-op-b"></label><button id="sx-op-check" type="button">Beide Werte prüfen</button><p id="sx-op-feedback" aria-live="polite"></p></fieldset>
<details><summary>2D-Anschauung der Basislösung</summary><div id="sx-geometry"></div></details>`;
root.append(extra);
$('operation-visual').after($('operation'));
$('practice').after($('setup'));
$('setup-check').onclick=()=>checkInputs(Array.from($('setup-fields').querySelectorAll('input')),$('setup-feedback'));
$('op-check').onclick=()=>checkInputs([$ ('op-a'),$('op-b')],$('op-feedback'));
$('custom-load').onclick=()=>{try{const parse=t=>{if(t.length>12)throw Error('Zahl zu lang.');const v=q(t);if(v.n>10000n*v.d||v.n< -10000n*v.d||v.d>10000n)throw Error('Zahl außerhalb der Eingabegrenzen.');return String(v);};const c=$('custom-c').value.trim().split(/\s+/).map(parse);const lines=$('custom-rows').value.trim().split(/\n/);const constraints=lines.map(line=>{const m=line.trim().match(/^(.*?)\s*(<=|>=|=)\s*(\S+)$/);if(!m)throw Error('Bedingung benötigt Koeffizienten, Vergleich und rechte Seite.');return k(m[1].trim().split(/\s+/).map(parse),m[2],parse(m[3]));});const candidate={name:'Eigenes Modell',story:'Eigenes kontinuierliches LP.',sense:$('sense').value,c,constraints};C.start(candidate);C.solve(candidate,200);buildFrames(candidate);customModel=candidate;if(!$('case').querySelector('[value="custom"]'))$('case').add(new Option('Eigenes Modell','custom'));$('case').value='custom';load();$('custom-feedback').textContent='Modell geprüft und geladen.';}catch(e){$('custom-feedback').textContent='Nicht geladen: '+e.message;}};

// Exercise state is independent of demo frames: learners choose their own valid pivots.
let training=null;
const trainingPanel=el('section','sx-training');trainingPanel.id='sx-training';trainingPanel.hidden=true;
root.querySelector('.sx-workspace').before(trainingPanel);
function freshTraining(){return {s:C.start(model),stage:'identify',draft:new Map(),round:0,log:[],pending:null,op:0};}
function trainInput(key,label,expected,rule,text=false){
 const input=el('input');input.type='text';input.autocomplete='off';input.spellcheck=false;input.placeholder='…';input.size=4;
 input.setAttribute('aria-label',label);input.dataset.key=key;input._expected=String(expected);input._rule=rule;input._text=text;input.value=training.draft.get(key)||'';
 input.oninput=()=>{training.draft.set(key,input.value);input.removeAttribute('aria-invalid');$('train-feedback').textContent='Eingabe geändert – bitte erneut prüfen.';$('train-solution').replaceChildren();};return input;
}
function trainButton(text,fn){const b=el('button','',text);b.type='button';b.onclick=fn;return b;}
function trainAdvance(stage){training.stage=stage;training.draft.clear();renderTraining();}
function trainCheck(done){
 const fields=Array.from(trainingPanel.querySelectorAll('input[data-key]'));let errors=0,empty=0;
 for(const field of fields){let ok=false;if(!field.value.trim())empty++;else try{ok=field._text?(field._expected==='–'?/^[-–—−]$/.test(field.value.trim()):field.value.trim()===field._expected):q(field.value).cmp(field._expected)===0;}catch{}field.setAttribute('aria-invalid',String(!ok));if(!ok)errors++;}
 if(errors){$('train-feedback').textContent=empty?`Noch ${empty} Felder leer; ${errors-empty} weitere Werte prüfen.`:`${errors} Werte stimmen noch nicht. Die markierten Felder kannst du korrigieren oder den Rechenweg öffnen.`;$('train-reveal').hidden=false;return;}
 done();
}
function trainReveal(){const out=$('train-solution');out.replaceChildren();for(const f of trainingPanel.querySelectorAll('input[aria-invalid="true"]'))out.append(el('p','',`${f.getAttribute('aria-label')}: ${f._rule} → ${f._expected}`));}
function trainTable(s,active,previous=null){
 const wrap=el('div','sx-table-wrap');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Dein ausfüllbares Tableau, horizontal scrollbar');
 const table=el('table');table.id='sx-train-table';table.append(el('caption','',`Dein Tableau · Phase ${s.phase} · Runde ${training.round}`));
 const head=el('thead'),cost=el('tr','sx-objective-row'),label=el('th','',s.phase===1?'c · Hilfsziel w':'c · Min-Ziel g');label.colSpan=2;cost.append(label);
 const cell=(key,label,value,rule,on)=>on?trainInput(key,label,value,rule):el('span','',String(value));
 s.cost.forEach((v,j)=>{const th=el('th');th.append(cell(`c:${j}`,`Kosten c(${s.names[j]})`,v,s.phase===1?'In Phase I: künstliche Variable 1, sonst 0.':j<model.c.length?`${model.sense==='max'?'−':''}(${model.c[j]})`:'Zusatzvariable: Kosten 0.',active('cost',null,j)));cost.append(th);});cost.append(el('th','','–'));head.append(cost);
 const headers=el('tr');['Zeile','cB',...s.names,'b'].forEach(t=>headers.append(el('th','',t)));head.append(headers);table.append(head);
 const body=el('tbody');s.rows.forEach((r,i)=>{const row=el('tr'),cb=el('td');row.append(el('th','',roman(i)));cb.append(cell(`cb:${i}`,`Basiskosten ${roman(i)}`,s.cost[s.basis[i]],`Einheitsvektorspalte ${s.names[s.basis[i]]}: c(${s.names[s.basis[i]]}) = ${s.cost[s.basis[i]]}.`,active('cb',i)));row.append(cb);
 r.forEach((v,j)=>{const td=el('td');let rule;
 if(previous){const st=previous;rule=st.kind==='normalize'?`${st.before.rows[i][j]} ÷ (${st.before.rows[i][st.col]})`:`${st.before.rows[i][j]} − (${st.factor}) × (${st.before.rows[st.pivotRow][j]})`;}
 else if(training.stage==='next-table'&&training.pending?.steps){const st=training.pending.steps.find(st=>st.row===i&&['normalize','eliminate'].includes(st.kind));rule=st.kind==='normalize'?`${st.before.rows[i][j]} ÷ (${st.before.rows[i][st.col]})`:`${st.before.rows[i][j]} − (${st.factor}) × (${st.before.rows[st.pivotRow][j]})`;}
 else rule=`Nebenbedingung ${i+1} normalisieren (b ≥ 0), Koeffizient in ${j===s.names.length?'b':s.names[j]} übernehmen; Schlupf +1, Überschuss −1, künstliche Variable +1; übrige Zusatzspalten 0.`;
 td.append(cell(`r:${i}:${j}`,`${roman(i)}, ${j===s.names.length?'b':s.names[j]}`,v,rule,active('row',i,j)));row.append(td);});body.append(row);});table.append(body);
 const foot=el('tfoot'),dr=el('tr'),dl=el('th','','δ = cB·A − c');dl.colSpan=2;dr.append(dl);C.objective(s).forEach((v,j)=>{const td=el('td');const products=s.rows.map((r,i)=>`(${s.cost[s.basis[i]]}) × (${r[j]})`).join(' + ');td.append(cell(`d:${j}`,j===s.names.length?'Zielwert':`δ(${s.names[j]})`,v,products+(j===s.names.length?'':` − (${s.cost[j]})`),active('delta',null,j)));dr.append(td);});foot.append(dr);table.append(foot);wrap.append(table);return wrap;
}
function trainOperationReference(step){
 const reference=el('section','sx-training-reference');reference.setAttribute('aria-label','Ausgangswerte für die Zeilenrechnung');
 const normalizing=step.kind==='normalize',divisor=step.before.rows[step.row][step.col];
 reference.append(el('h4','','Deine Ausgangswerte'),el('p','',normalizing?`Neue Zeile ${roman(step.row)} = alte Zeile ${roman(step.row)} ÷ (${divisor}).`:`Neue Zeile ${roman(step.row)} = alte Zeile ${roman(step.row)} − (${step.factor}) × Pivotzeile ${roman(step.pivotRow)}.`));
 reference.append(el('p','sx-training-hint',normalizing?'Teile jeden alten Wert durch das Pivotelement. Auch die rechte Seite b wird geteilt.':'Die Pivotzeile ist bereits normiert. Verwende für jede Spalte den alten Wert der Zielzeile und den Wert derselben Spalte der Pivotzeile – einschließlich b.'));
 const values=el('div','sx-training-operands');
 step.before.rows[step.row].forEach((value,j)=>{
  const card=el('div','sx-training-operand');card.dataset.column=String(j);
  card.append(el('strong','',j===step.before.names.length?'b · rechte Seite':step.before.names[j]),el('p','',`Alt (${roman(step.row)}): ${value}`));
  if(!normalizing)card.append(el('p','',`Pivot (${roman(step.pivotRow)}): ${step.before.rows[step.pivotRow][j]}`));
  card.append(el('p','sx-training-expression',normalizing?`(${value}) ÷ (${divisor}) = ?`:`(${value}) − (${step.factor}) × (${step.before.rows[step.pivotRow][j]}) = ?`));
  values.append(card);
 });
 reference.append(values);return reference;
}
function renderTraining(){
 training??=freshTraining();const t=training,s=t.s,guided=$('mode').value==='practice';if(!guided&&t.stage==='identify')t.stage='start';
 root.classList.add('sx-training-active');trainingPanel.hidden=false;trainingPanel.replaceChildren();root.dataset.mode=$('mode').value;root.dataset.trainingStage=t.stage;
 const heading=el('div','sx-training-heading');heading.append(el('h3','',guided?'Geführt selbst rechnen':'Ohne Führung lösen'),trainButton('Übung neu starten',()=>{training=freshTraining();renderTraining();}));trainingPanel.append(heading);
 const task=el('div','sx-training-model');task.append(el('strong','',`${model.sense} f = ${expr(model.c)}`));model.constraints.forEach((v,i)=>task.append(el('p','',`${roman(i)}: ${expr(v.a)} ${v.op.replace('<=','≤').replace('>=','≥')} ${v.b}`)));task.append(el('p','','Alle Entscheidungsvariablen sind nichtnegativ.'));trainingPanel.append(task);
 const prompt=el('h4');trainingPanel.append(prompt);const work=el('div','sx-training-work');trainingPanel.append(work);
 const feedback=el('p');feedback.id='sx-train-feedback';feedback.setAttribute('aria-live','polite');
 const solution=el('div');solution.id='sx-train-solution';solution.setAttribute('aria-live','polite');
 const reveal=trainButton('Rechenweg zu den markierten Feldern',trainReveal);reveal.id='sx-train-reveal';reveal.hidden=true;
 const check=(fn,text='Eingaben prüfen')=>work.append(trainButton(text,()=>trainCheck(fn)));
 const stableNext=()=>trainAdvance('decision');
 if(t.stage==='identify'){
  prompt.textContent='Was ist die Zielfunktion? Klicke sie an.';
  [`${model.sense} f = ${expr(model.c)}`,...model.constraints.map(v=>`${expr(v.a)} ${v.op} ${v.b}`)].forEach((text,i)=>work.append(trainButton(text,()=>{if(i===0)trainAdvance('constraints');else feedback.textContent='Das ist eine Nebenbedingung: Sie begrenzt die Entscheidung. Die Zielfunktion sagt, was wir optimieren.';})));
 }else if(t.stage==='constraints'){
  prompt.textContent='Welche Aussagen sind Nebenbedingungen? Markiere alle Grenzen, nicht das Ziel.';
  const options=[`${model.sense} f = ${expr(model.c)}`,...model.constraints.map(v=>`${expr(v.a)} ${v.op} ${v.b}`)];options.forEach((text,i)=>{const label=el('label','sx-training-choice'),cb=el('input');cb.type='checkbox';cb.dataset.choice=String(i);label.append(cb,el('span','',text));work.append(label);});
  work.append(trainButton('Auswahl prüfen',()=>{const fields=Array.from(work.querySelectorAll('[data-choice]'));if(fields.every((f,i)=>f.checked===(i>0)))trainAdvance('extras');else feedback.textContent='Jede Ungleichung oder Gleichung begrenzt die Variablen. Das Min/Max-Ziel gehört nicht zu den Nebenbedingungen.';}));
 }else if(t.stage==='extras'){
  prompt.textContent='Welche Zusatzvariablen brauchst du nach der Normalisierung auf b ≥ 0?';
  model.constraints.forEach((v,i)=>{const label=el('label','sx-training-choice',`${roman(i)}: `),select=el('select');select.dataset.extra=String(i);select.add(new Option('Bitte wählen',''));[['slack','+ Schlupfvariable'],['surplus','− Überschussvariable + künstliche Variable'],['art','Künstliche Variable (Gleichung)']].forEach(([value,text])=>select.add(new Option(text,value)));label.append(select);work.append(label);});
  work.append(trainButton('Zusatzvariablen prüfen',()=>{let ok=true;work.querySelectorAll('[data-extra]').forEach((select,i)=>{const v=model.constraints[i];let op=v.op;if(q(v.b).cmp(0)<0)op=op==='='?'=':op==='<='?'>=':'<=';const right=op==='<='?'slack':op==='>='?'surplus':'art';if(select.value!==right){ok=false;select.setAttribute('aria-invalid','true');}});if(ok)trainAdvance('cost');else feedback.textContent='Zuerst negative rechte Seiten mit −1 normalisieren (Richtung umkehren). Dann: ≤ braucht +s, ≥ braucht −u und +a, = braucht +a.';}));
 }else if(['start','cost','rows','cb','delta','next-table'].includes(t.stage)){
  const stage=t.stage,row=t.setupRow||0,target=t.pending?.next||s;
  prompt.textContent=({start:'Stelle das vollständige Starttableau auf.',cost:`Trage die Zielkoeffizienten c ein.${s.phase===1?' Wir beginnen mit dem Hilfsziel w, nicht dem Originalziel.':''}`,rows:`Trage Nebenbedingung ${roman(row)} in die entsprechende Zeile ein.`,cb:'Bestimme cB aus den Einheitsvektorspalten.',delta:'Berechne δ für jede Spalte und den Zielwert.', 'next-table':'Berechne das nächste vollständige Tableau.'})[stage];
  const active=(type,i)=>stage==='start'||stage==='next-table'||stage==='cost'&&type==='cost'||stage==='rows'&&type==='row'&&i===row||stage==='cb'&&type==='cb'||stage==='delta'&&type==='delta';
  // In guided setup, future stages stay blank and disabled instead of revealing answers.
  if(stage==='next-table'&&t.pending?.cleanup)work.append(el('p','','Phase II: Künstliche Null-Basisvariablen herauspivotieren; redundante Nullzeilen entfernen. Künstliche Spalten streichen und ursprüngliche Min-Kosten wieder einsetzen. Danach cB und δ neu berechnen.'));
  const table=trainTable(target,active);if(guided&&['cost','rows','cb'].includes(stage)){
   const types=stage==='cost'?['cb','row','delta']:stage==='rows'?['cb','delta']:['delta'];
   table.querySelectorAll('tbody tr').forEach((tr,i)=>{if(types.includes('cb'))tr.children[1].replaceChildren(el('span','','…'));if(types.includes('row')||stage==='rows'&&i>row)Array.from(tr.children).slice(2).forEach(c=>c.replaceChildren(el('span','','…')));});
   if(types.includes('delta'))Array.from(table.querySelectorAll('tfoot td')).forEach(c=>c.replaceChildren(el('span','','…')));
  }work.append(table);
  check(()=>{if(stage==='cost'){t.setupRow=0;trainAdvance('rows');}else if(stage==='rows'){if(row+1<s.rows.length){t.setupRow=row+1;trainAdvance('rows');}else trainAdvance('cb');}else if(stage==='cb')trainAdvance('delta');else if(stage==='next-table'){t.s=target;t.pending=null;t.round++;stableNext();}else stableNext();});
 }else if(t.stage==='decision'){
  prompt.textContent=guided?'Prüfe δ und wähle den nächsten Schritt.':'Deine Entscheidung';work.append(trainTable(s,()=>false));
  const label=el('label','','Nächste Aktion '),action=el('select');action.id='sx-train-action';action.add(new Option('Bitte wählen',''));[['pivot','Pivot durchführen'],['optimal','Optimal'],['phase-end','Phase I beenden'],['infeasible','Unzulässig'],['unbounded','Unbeschränkt']].forEach(([v,text])=>action.add(new Option(text,v)));label.append(action);work.append(label);
  work.append(trainButton('Entscheidung prüfen',()=>{const c=C.choice(s);if(action.value!==c.kind){feedback.textContent='Noch nicht: δ > 0 bedeutet Verbesserung. In Phase I entscheidet zusätzlich der Hilfszielwert; ohne positiven Spalteneintrag gibt es keinen Engpass.';return;}if(c.kind==='pivot')trainAdvance('column');else if(c.kind==='phase-end'){t.pending=C.phaseTwo(s);t.stage='next-table';t.draft.clear();renderTraining();}else if(c.kind==='optimal')trainAdvance('result');else{prompt.textContent=c.kind==='infeasible'?'Richtig: unzulässig. Das minimale Hilfsziel ist positiv.':'Richtig: unbeschränkt. Es gibt keine endliche Schrittgrenze.';work.replaceChildren(trainTable(s,()=>false));}}));
 }else if(t.stage==='column'||t.stage==='ratios'||t.stage==='pivot'){
  prompt.textContent=({column:'Wähle die eintretende Spalte.',ratios:'Berechne den Engpass b/a für jede Zeile. Für a ≤ 0 trage einen Bindestrich (-) ein.',pivot:'Wähle die Pivotzeile mit dem kleinsten zulässigen Quotienten.'})[t.stage];work.append(trainTable(s,()=>false));
  if(t.stage==='column'){
   s.names.forEach((name,j)=>work.append(trainButton(name,()=>{if(s.basis.includes(j)||C.objective(s)[j].cmp(0)<=0){feedback.textContent='Diese Spalte verbessert das Min-Ziel nicht: Wähle eine Nichtbasisspalte mit δ > 0.';return;}t.col=j;trainAdvance(guided?'ratios':'pivot');})));
  }else if(t.stage==='ratios'){
   s.rows.forEach((r,i)=>{const positive=r[t.col].cmp(0)>0;const label=el('label','sx-training-choice',`${roman(i)}: `);label.append(trainInput(`ratio:${i}`,`Quotient ${roman(i)}`,positive?r.at(-1).div(r[t.col]):'–',positive?`${r.at(-1)} ÷ (${r[t.col]})`:`${r[t.col]} ≤ 0, deshalb kein zulässiger Quotient.`,!positive));work.append(label);});check(()=>trainAdvance('pivot'));
  }else s.rows.forEach((r,i)=>work.append(trainButton(roman(i),()=>{try{t.pending=C.pivot(s,i,t.col);t.op=0;t.log.push(`Runde ${t.round+1}: ${s.names[t.col]} tritt in ${roman(i)} ein.`);trainAdvance(guided?'operation':'next-table');}catch{feedback.textContent='Nicht diese Zeile: Nur positive Spaltenwerte verwenden und den kleinsten Quotienten b/a wählen; null ist erlaubt.';}})));
 }else if(t.stage==='operation'){
  const step=t.pending.steps[t.op];if(step.kind==='basis'){t.s=t.pending.next;t.pending=null;t.round++;trainAdvance('cb');return;}
  prompt.textContent=step.kind==='normalize'?`Normiere ${roman(step.row)}: Teile die ganze Zeile durch ${step.before.rows[step.row][step.col]}.`:`Eliminiere in ${roman(step.row)}: alte Zeile − (${step.factor}) × ${roman(step.pivotRow)} (normierte Pivotzeile).`;
  work.append(trainOperationReference(step));
  const opTable=trainTable(step.after,(type,i)=>type==='row'&&i===step.row,step);opTable.querySelector('tfoot').hidden=true;work.append(opTable);check(()=>{t.op++;trainAdvance('operation');});
 }else if(t.stage==='result'){
  prompt.textContent='Lies die Lösung ab und rechne zum Originalziel zurück.';const sol=C.solution(s);sol.x.forEach((v,j)=>{const label=el('label','sx-training-choice',`x${j+1}: `);label.append(trainInput(`x:${j}`,`Lösung x${j+1}`,v,'Basisvariable: rechte Seite der Einheitsvektorzeile. Nichtbasisvariable: 0.'));work.append(label);});const label=el('label','sx-training-choice','Originalziel f: ');label.append(trainInput('f','Originalziel f',sol.value,`${model.sense==='max'?'−':''}(${sol.internal})`));work.append(label);check(()=>{prompt.textContent='Geschafft! Du hast das Modell eigenständig gelöst.';work.replaceChildren(el('p','',`x = (${sol.x.join(', ')}), f = ${sol.value}.`),trainButton('Jetzt ohne Führung lösen',()=>{$('mode').value='free';training=freshTraining();renderTraining();}));});
 }
 trainingPanel.append(feedback,reveal,solution);if(t.log.length){const history=el('details');history.append(el('summary','','Deine bisherigen Basiswechsel'));t.log.forEach(text=>history.append(el('p','',text)));trainingPanel.append(history);}
 // Keep the learner's tableau in the same left-hand workspace as the demo.
 const workspace=el('div','sx-training-layout'),board=el('div','sx-training-board'),guide=el('aside','sx-training-guide');
 guide.setAttribute('aria-label',guided?'Schrittweise Führung':'Deine Aktionen');
 let table=work.querySelector('.sx-table-wrap');
 if(!table){
  table=trainTable(s,()=>false);
  if(['identify','constraints','extras'].includes(t.stage)){
   table.querySelectorAll('thead tr:first-child th:not(:first-child),tbody td,tfoot td').forEach(cell=>cell.replaceChildren(el('span','','…')));
  }
 }
 board.append(table);
 if(['identify','constraints','extras'].includes(t.stage))board.append(el('p','sx-training-hint','Hier entsteht dein Tableau. Die Werte trägst du nach der Modellvorbereitung Schritt für Schritt ein.'));
 guide.append(el('p','sx-eyebrow',guided?'DEIN NÄCHSTER SCHRITT':'SELBST RECHNEN'));
 // Move the existing controls, preserving all handlers and validation semantics.
 Array.from(trainingPanel.children).filter(node=>node!==heading&&node!==task).forEach(node=>guide.append(node));
 workspace.append(board,guide);trainingPanel.append(workspace);formatNotation(trainingPanel);
}

cases.forEach((c,i)=>$('case').add(new Option(c.name,String(i))));load();
})();
