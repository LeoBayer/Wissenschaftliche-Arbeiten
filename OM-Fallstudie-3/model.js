(function(root){
'use strict';
function gamma(z){const p=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];if(z<.5)return Math.PI/(Math.sin(Math.PI*z)*gamma(1-z));z-=1;let x=.9999999999998099;for(let i=0;i<p.length;i++)x+=p[i]/(z+i+1);const t=z+7.5;return Math.sqrt(2*Math.PI)*t**(z+.5)*Math.exp(-t)*x;}
function survival(t,b,e){return Math.exp(-((t/e)**b));}
function cycle(T,b,e){const n=320,h=T/n;let s=1+survival(T,b,e);for(let i=1;i<n;i++)s+=(i%2?4:2)*survival(i*h,b,e);return s*h/3;}
function cost(T,b,e,cp,cf){const s=survival(T,b,e);return (cp*s+cf*(1-s))/cycle(T,b,e);}
function evaluate(p){
 const {beta:b,eta:e,part,minute,mechanical,search,calibration,rework,referenceCalibration,maxRisk}=p;
 const mean=e*gamma(1+1/b),cp=part+minute*(mechanical+calibration),cf=cp+minute*search+rework,basecf=part+minute*(mechanical+search+referenceCalibration)+rework,alarm=cf/mean,reference=basecf/mean;
 const cap=maxRisk>=1?Infinity:e*(-Math.log1p(-maxRisk))**(1/b);
 const series=[];let best={T:Infinity,k:alarm,risk:1};
 for(let T=10;T<=Math.min(5000,Math.ceil(e*6/10)*10);T+=10){const k=cost(T,b,e,cp,cf),risk=1-survival(T,b,e);series.push({T,k,risk});if(T<=cap+1e-8&&(k<best.k||best.T===Infinity&&maxRisk<1))best={T,k,risk};}
 if(maxRisk<1&&best.T===Infinity)best=null;
 return {mean,cp,cf,reference,alarm,best,series,cap,savings:best?1000*(reference-best.k):NaN};
}
root.NozzleModel={gamma,survival,cycle,cost,evaluate};
})(typeof module==='object'?module.exports:window);
