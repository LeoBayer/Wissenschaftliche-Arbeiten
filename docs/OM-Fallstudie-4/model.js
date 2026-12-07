/* Standalone analytic sensitivity, not a replica of the course simulator. */
(function(scope){
 function plan(data,o){
  if(!['A','B','C','D'].includes(o.structure)||!Number.isInteger(o.part)||o.part<0||o.part>2||![o.z,o.meanScale,o.sdScale,o.service].every(Number.isFinite)||o.z<0||o.z>4||o.meanScale<.1||o.meanScale>3||o.sdScale<.1||o.sdScale>3||o.service<0||o.service>5)throw Error('Bitte gültige Werte verwenden: z 0–4, Faktoren 0,1–3 und Händlerfrist 0–5 Tage.');
  return data.params.slice(o.part*4,o.part*4+4).map((p,j)=>{
   const daily='CD'.includes(o.structure),r=j&&daily?1:7,L=p.Zeit_Bestellung_bis_Eingang_L_Tage;
   const wait=!j||!o.calendar?0:o.structure==='A'?[0,4,4,1][j]:o.structure==='C'?2:0;
   const service=j?o.service:0,T=Math.max(0,r+L+wait-service),mu=p.Nachfrage_mu_je_Woche*o.meanScale,sd=p.Nachfrage_sigma_je_Woche*o.sdScale;
   const mean=mu*T/7,safety=o.z*sd*Math.sqrt(T/7);
   return {place:data.places[j],mu,sd,r,L,wait,service,T,mean,safety,S:Math.ceil(mean+safety)};
  });
 }
 function checkStocks(values){return Array.isArray(values)&&values.length===3&&values.every(row=>Array.isArray(row)&&row.length===4&&row.every(x=>Number.isInteger(x)&&x>=0&&x<=10000));}
 function match(data,structure,values){if(!checkStocks(values))throw Error('Alle zwölf Zielbestände müssen ganze Zahlen von 0 bis 10.000 sein.');return [...data.results].reverse().find(r=>r.structure===structure&&r.values.every((row,i)=>row.every((v,j)=>v===values[i][j])))||null;}
 function cost(result,basis){return result.cost+(basis==='audit'&&'BD'.includes(result.structure)?9360:0);}
 const api={plan,checkStocks,match,cost};scope.OM4=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
