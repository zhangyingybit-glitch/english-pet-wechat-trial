// 16 kHz mono. Amplitude only gates unusable input. The recognizer and
// time-aligned spectral envelope determine the word-match levels.
export function mono(input,hz){
 if(hz===16000)return new Float32Array(input)
 const step=hz/16000, x=new Float32Array(Math.floor(input.length/step))
 for(let i=0;i<x.length;i++){
  const from=i*step,to=from+step
  let sum=0
  for(let j=Math.floor(from);j<to;j++)sum+=(input[j]||0)*(Math.min(j+1,to)-Math.max(j,from))
  x[i]=sum/step
 }
 return x
}
function norm(x,start,n){
 let s=0;for(let k=start;k<start+n;k++)s+=x[k]*x[k]
 return Math.sqrt(s/n)
}
function periodicity(x,start){
 let max=0
 for(let lag=30;lag<212;lag+=2){
  let xy=0,xx=0,yy=0
  for(let i=start;i<start+320;i+=2){
   const a=x[i],b=x[i+lag]
   xy+=a*b;xx+=a*a;yy+=b*b
  }
  max=Math.max(max,xy/Math.sqrt(xx*yy+1e-18))
 }
 return max
}
export function prepare(input,hz){
 const x=mono(input,hz),e=[]
 for(let i=0;i+160<=x.length;i+=160)e.push(norm(x,i,160))
 const peak=Math.max(...e)
 if(!e.length||peak<.013)return null
 const floor=e.slice().sort((a,b)=>a-b)[Math.floor(.1*e.length)]
 const threshold=Math.max(.003,peak*.039,Math.min(peak*.16,floor*2.6))
 const a=e.findIndex(v=>v>threshold),b=e.findLastIndex(v=>v>threshold)
 if(b-a<10||b-a>200)return null
 let voiced=0,active=0
 for(let j=a;j<=b;j++){
  if(e[j]>.13*peak)active++
  if(j*160+540<x.length&&j%2===0&&e[j]>peak*.14&&periodicity(x,j*160)>.45)voiced++
 }
 if(active<6||voiced<2)return null
 const clean=x.slice(Math.max(0,a-4)*160,Math.min(e.length,b+6)*160)
 let clipped=0
 for(let j=0;j<clean.length;j++){
  if(Math.abs(clean[j])>.985)clipped++
  clean[j]=Math.min(.99,Math.max(-.99,clean[j]*.34/peak))
 }
 const duration=(b+1-a)*.01
 const shaped=features(clean)
 if(!shaped)return null
 return {clean,duration,features:shaped,clipped:clipped/clean.length}
}
const filters=Array.from({length:54},(_,i)=>2*Math.cos(2*Math.PI*(150*Math.pow(43,i/53))/16000))
const win=Float32Array.from({length:400},(_,i)=>.54-.46*Math.cos(2*Math.PI*i/399))
// Log-spaced band energies with frame-wise gain normalization.
function features(x){
 const frames=[],frame=new Float32Array(400)
 for(let j=0;j+400<=x.length;j+=240){
  if(norm(x,j,400)<.014)continue
  for(let k=0;k<400;k++)frame[k]=win[k]*(x[j+k]-.96*(x[j+k-1]||0))
  const row=[]
  for(let f=0;f<54;f+=3){
   let energy=0
   for(let k=f;k<f+3;k++){
    let a=0,b=0,c=filters[k]
    for(let i=0;i<400;i++){let t=frame[i]+c*a-b;b=a;a=t}
    energy+=a*a+b*b-c*a*b
   }
   row.push(Math.log(.015+energy))
  }
  const avg=row.reduce((a,b)=>a+b,0)/row.length
  let sd=Math.sqrt(row.reduce((a,b)=>a+(b-avg)**2,0)/row.length)
  if(sd>0.35)frames.push(row.map(v=>Math.round(20*(v-avg)/sd)))
 }
 if(frames.length<5)return null
 let flux=0
 for(let i=1;i<frames.length;i++)flux+=dist(frames[0],frames[i])
 return flux/frames.length>.065?frames:null
}
function dist(a,b){
 let t=0
 for(let k=0;k<a.length;k++)t+=(a[k]-b[k])**2
 return t/14400
}
function compare(x,y){
 const n=x.length,m=y.length
 let last=new Float32Array(m+1).fill(Infinity),row=new Float32Array(m+1)
 last[0]=0
 for(let i=1;i<=n;i++){
  row[0]=Infinity
  for(let j=1;j<=m;j++){
   const diff=dist(x[i-1],y[j-1])
   row[j]=diff+Math.min(last[j-1]+diff,last[j]+.075,row[j-1]+.075)
  }
  ;[row,last]=[last,row]
 }
 return last[m]/(n+m)
}
export function similarity(features,bank){
 return Object.entries(bank).map(([word,variants])=>[word,Math.min(...variants.map(y=>compare(features,y)))]).sort((a,b)=>a[1]-b[1])
}
