let worker,ready,timer
function release(){
 clearTimeout(timer)
 worker?.terminate()
 worker=ready=null
}
const trouble='语音模型暂时无法使用。请检查网络，点一下再试。'
export function warmup(){
 if(ready)return ready
 ready=new Promise((resolve,reject)=>{
  worker=new Worker(new URL('./ai/worker.mjs?v=4',import.meta.url),{type:'module'})
  const fail=()=>{release();reject(Error(trouble))}
  timer=setTimeout(fail,25000)
  worker.onerror=fail
  worker.onmessage=({data})=>{
   if(data.failed)return fail()
   if(data.ready){clearTimeout(timer);resolve(worker)}
  }
 })
 ready.catch(()=>{ready=null})
 return ready
}
export async function grade(buffer,target){
 const engine=await warmup()
 const raw=buffer.getChannelData(0).slice()
 return new Promise((resolve,reject)=>{
  const fail=()=>{release();reject(Error(trouble))}
  timer=setTimeout(fail,12000)
  engine.onerror=fail
  engine.onmessage=({data})=>{
   if(data.failed||!data.grade)return fail()
   clearTimeout(timer)
   engine.onmessage=null
   resolve(data.grade)
  }
  engine.postMessage({raw,rate:buffer.sampleRate,target},[raw.buffer])
 })
}
