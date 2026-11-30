/* Original Study Lab implementation. Exact rational arithmetic; course delta = c_B A - c. */
(function(root){
'use strict';
class Q {
 constructor(n,d=1n){n=BigInt(n);d=BigInt(d);if(!d)throw Error('Nenner darf nicht 0 sein.');if(d<0n){n=-n;d=-d;}let a=n<0n?-n:n,b=d;while(b){[a,b]=[b,a%b];}this.n=n/(a||1n);this.d=d/(a||1n);Object.freeze(this);}
 static of(v){if(v instanceof Q)return v;const s=String(v).trim().replace(',','.');if(/^[+-]?\d+\/[+-]?\d+$/.test(s)){const [a,b]=s.split('/');return new Q(a,b);}if(!/^[+-]?\d+(\.\d+)?$/.test(s)||s.length>30)throw Error('Zahl als ganze Zahl, Dezimalzahl oder Bruch eingeben.');const [a,b='']=s.split('.');return new Q(a+b,10n**BigInt(b.length));}
 add(v){v=Q.of(v);return new Q(this.n*v.d+v.n*this.d,this.d*v.d);}
 neg(){return new Q(-this.n,this.d);}
 sub(v){return this.add(Q.of(v).neg());}
 mul(v){v=Q.of(v);return new Q(this.n*v.n,this.d*v.d);}
 div(v){v=Q.of(v);return new Q(this.n*v.d,this.d*v.n);}
 cmp(v){v=Q.of(v);const a=this.n*v.d-v.n*this.d;return a<0n?-1:a>0n?1:0;}
 toString(){return this.d===1n?String(this.n):`${this.n}/${this.d}`;}
}
const q=Q.of,zero=()=>q(0),copy=s=>({...s,rows:s.rows.map(r=>r.slice()),basis:s.basis.slice(),names:s.names.slice(),cost:s.cost.slice(),art:s.art.slice()});
function objective(s){const n=s.names.length;return Array.from({length:n+1},(_,j)=>s.rows.reduce((v,r,i)=>v.add(s.cost[s.basis[i]].mul(r[j])),j===n?zero():s.cost[j].neg()));}
function start(model){
 if(!['min','max'].includes(model.sense)||!Array.isArray(model.c)||!model.c.length||model.c.length>6||!model.constraints?.length||model.constraints.length>8)throw Error('Unterstützt: min/max, 1–6 nichtnegative Variablen und 1–8 Nebenbedingungen.');
 const original=model.c.map(q),n=original.length,names=original.map((_,i)=>`x${i+1}`),basis=[],art=[],rows=[],normalization=[];
 for(const [i,k] of model.constraints.entries()){
  if(k.a.length!==n||!['<=','>=','='].includes(k.op))throw Error('Ungültige Nebenbedingung.');
  let a=k.a.map(q),b=q(k.b),op=k.op;
  if(b.cmp(0)<0){a=a.map(v=>v.neg());b=b.neg();op=op==='='?'=':op==='<='?'>=':'<=';normalization.push(`Nebenbedingung ${i+1}: mit −1 multipliziert; Ungleichungsrichtung umgekehrt.`);}
  rows.push([...a,b]);normalization.push(`Nebenbedingung ${i+1}: ${op==='='?'Gleichung':op==='<='?'+ Schlupfvariable':'− Überschussvariable'}${op==='<='?'':'; künstliche Startbasis'}.`);
  // Extend all rows already created; future rows are padded below.
  const add=(name,value)=>{const j=names.length;names.push(name);for(const r of rows){while(r.length<j+1)r.splice(r.length-1,0,zero());r.splice(r.length-1,0,zero());}rows[i][j]=q(value);return j;};
  while(rows[i].length<names.length+1)rows[i].splice(rows[i].length-1,0,zero());
  if(op!=='='){const j=add(`${op==='<='?'s':'u'}${i+1}`,op==='<='?1:-1);if(op==='<=')basis.push(j);}
  if(op!=='<='){const j=add(`a${i+1}`,1);basis.push(j);art.push(j);}
 }
 const phase=art.length?1:2;
 const s={rows,basis,names,art,phase,original,sense:model.sense,normalization};
 s.cost=names.map((_,j)=>phase===1?q(art.includes(j)?1:0):j<n?(model.sense==='max'?original[j].neg():original[j]):zero());
 return s;
}
function choice(s){
 const d=objective(s),nonbasic=s.names.map((_,j)=>j).filter(j=>!s.basis.includes(j));
 // Bland's rule provides deterministic tie breaking and avoids cycling.
 const col=nonbasic.find(j=>d[j].cmp(0)>0);
 if(col===undefined)return {kind:s.phase===1?(d.at(-1).cmp(0)>0?'infeasible':'phase-end'):'optimal',delta:d};
 const ratios=s.rows.map(r=>r[col].cmp(0)>0?r.at(-1).div(r[col]):null);let row;
 ratios.forEach((v,i)=>{if(v!==null&&(row===undefined||v.cmp(ratios[row])<0||(v.cmp(ratios[row])===0&&s.basis[i]<s.basis[row])))row=i;});
 return {kind:row===undefined?'unbounded':'pivot',col,row,ratios,delta:d};
}
function pivot(s,row,col,cleanup=false){
 if(!Number.isInteger(row)||!Number.isInteger(col)||!s.rows[row]||col<0||col>=s.names.length||s.rows[row][col].cmp(0)===0)throw Error('Ungültiges Pivotelement.');
 if(!cleanup){const c=choice(s);if(c.kind!=='pivot'||c.delta[col].cmp(0)<=0||s.basis.includes(col)||s.rows[row][col].cmp(0)<=0)throw Error('Keine zulässige Verbesserung.');const ratios=s.rows.filter(r=>r[col].cmp(0)>0).map(r=>r.at(-1).div(r[col]));if(ratios.some(v=>v.cmp(s.rows[row].at(-1).div(s.rows[row][col]))<0))throw Error('Quotiententest nicht erfüllt.');}
 const next=copy(s),p=s.rows[row][col],normalized=s.rows[row].map(v=>v.div(p));
 const steps=[{kind:'normalize',row,col,before:copy(s),after:null,text:`Z${row+1} ← Z${row+1} / (${p})`}];
 next.rows[row]=normalized;steps[0].after=copy(next);
 for(let i=0;i<s.rows.length;i++)if(i!==row){const before=copy(next),factor=s.rows[i][col];next.rows[i]=s.rows[i].map((v,j)=>v.sub(factor.mul(normalized[j])));steps.push({kind:'eliminate',row:i,pivotRow:row,col,factor,before,after:copy(next),text:`Z${i+1} ← Z${i+1} − (${factor}) · Z${row+1}`});}
 next.basis[row]=col;
 steps.push({kind:'basis',row,col,before:steps.at(-1).after,after:copy(next),text:`Basiswechsel: ${s.names[s.basis[row]]} verlässt, ${s.names[col]} tritt ein. δ wird mit der neuen Basis neu berechnet.`});
 return {next,steps};
}
function phaseTwo(s){
 if(s.phase!==1||choice(s).kind!=='phase-end')throw Error('Phase I muss mit Hilfszielwert 0 enden.');
 let next=copy(s);const cleanup=[];
 for(let i=0;i<next.rows.length;i++)if(next.art.includes(next.basis[i])){
  const j=next.names.findIndex((_,j)=>!next.art.includes(j)&&!next.basis.includes(j)&&next.rows[i][j].cmp(0)!==0);
  if(j>=0){const p=pivot(next,i,j,true);cleanup.push(...p.steps);next=p.next;}
  else {next.rows.splice(i,1);next.basis.splice(i,1);cleanup.push({kind:'redundant',state:copy(next),text:'Redundante Nullzeile entfernt.'});i--;}
 }
 const keep=next.names.map((_,j)=>j).filter(j=>!next.art.includes(j));
 next.rows=next.rows.map(r=>[...keep.map(j=>r[j]),r.at(-1)]);next.basis=next.basis.map(j=>keep.indexOf(j));next.names=keep.map(j=>next.names[j]);next.art=[];next.phase=2;
 next.cost=keep.map(j=>j<next.original.length?(next.sense==='max'?next.original[j].neg():next.original[j]):zero());
 return {next,cleanup};
}
function solution(s){const x=s.original.map(()=>zero());s.basis.forEach((j,i)=>{if(j<x.length)x[j]=s.rows[i].at(-1);});const internal=objective(s).at(-1);return {x,internal,value:s.sense==='max'?internal.neg():internal};}
function solve(model,limit=200){let s=start(model),history=[s];for(let k=0;k<limit;k++){const c=choice(s);if(c.kind==='pivot')s=pivot(s,c.row,c.col).next;else if(c.kind==='phase-end')s=phaseTwo(s).next;else return {state:s,kind:c.kind,history,...solution(s)};history.push(s);}throw Error('Iterationsgrenze erreicht.');}
const api={Q,start,objective,choice,pivot,phaseTwo,solution,solve};if(typeof module!=='undefined')module.exports=api;root.SimplexCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
