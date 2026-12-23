// Local-only sound. We keep one short take in RAM until it is graded or discarded.
let ctx,active,serial=0,stream,node,stopTake
export function context(){
 if(!ctx||ctx.state==='closed')ctx=new (window.AudioContext||window.webkitAudioContext)()
 if(ctx.state!=='running')ctx.resume().catch(()=>{})
 return ctx
}
// Start the device inside the gesture. Some mobile browsers only accept
// activation on touchend, others on pointerdown. Do not play a silent clip.
export function primeAudio(){
 try{if(!ctx||ctx.state!=='running')context()}catch{}
}
async function waitForAudio(ac){
 if(ac.state==='running')return
 let timer
 try{
  await Promise.race([ac.resume(),new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(Error('请点一下喇叭启用声音。')),4200)
  })])
 }finally{clearTimeout(timer)}
}
export function silence(){
 serial++
 stopEffects()
 if(active){try{active.stop()}catch{}active=null}
 if(stopTake)stopTake(false)
 stream?.getTracks().forEach(t=>t.stop());stream=null
}
export function playBuffer(buffer,token,onReady){
 return new Promise((resolve,reject)=>{
  if(token!==serial)return resolve(false)
  const ac=context(),source=ac.createBufferSource()
  active=source;source.buffer=buffer;source.connect(ac.destination)
  let clockCheck
  // A running state can precede the first device render. Keep the visual
  // loading hint until the audio clock has actually begun to move.
  const startTime=ac.currentTime
  const checkClock=()=>{
   if(token!==serial)return
   if(ac.currentTime>startTime)onReady()
   else clockCheck=setTimeout(checkClock,40)
  }
  const timeout=setTimeout(()=>{
   clearTimeout(clockCheck)
   if(token!==serial)return resolve(false)
   reject(Error('声音未能播放，请检查音量后重试。'));silence()
  },(buffer.duration+5)*1000)
  source.onended=()=>{
   clearTimeout(timeout);clearTimeout(clockCheck)
   if(active===source)active=null
   source.disconnect();resolve(serial===token)
  }
  try{source.start();if(onReady)checkClock()}catch(e){
   clearTimeout(timeout);source.disconnect()
   if(active===source)active=null
   reject(e)
  }
 })
}
// Fetch ahead without creating an audio context before the first tap.
// Every playback uses a new source node, even when it shares a decoded clip.
const raw=new Map(),decoded=new Map()
function get(map,id,make){
 if(!map.has(id)){
  const work=make().catch(e=>{map.delete(id);throw e})
  map.set(id,work)
 }
 return map.get(id)
}
function bytes(id){
 return get(raw,id,async()=>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500)
  try{
   const r=await fetch('voice/sample-'+id+'.wav?v=4',{signal:ctrl.signal})
   if(!r.ok)throw Error('这段声音暂时无法加载。')
   return await r.arrayBuffer()
  }finally{clearTimeout(timer)}
 })
}
function clip(id,ac){
 return get(decoded,id,async()=>{
  try{return await ac.decodeAudioData(await bytes(id))}
  finally{raw.delete(id)}
 })
}
export function preload(w,next){
 const ids=['normal','slow','example'].map(kind=>wordAudio(w,kind))
 if(next)ids.push(wordAudio(next,'normal'))
 ids.push(...w.parts.map(sound),...['parts','blend','picture','choose','spell','challenge'].map(k=>'cue-'+k))
 for(const id of new Set(ids)){
  if(!decoded.has(id))(ctx&&ctx.state!=='closed'?clip(id,ctx):bytes(id)).catch(()=>{})
 }
}
export async function play(data,onReady){
 silence()
 const token=serial,ac=context()
 const ready=waitForAudio(ac)
 const [buffer]=await Promise.all([typeof data==='string'?clip(data,ac):data,ready])
 return playBuffer(buffer,token,onReady)
}
export function wordAudio(w,kind){return 'word-'+w.key+'-'+kind}
const units={'æ':'a','b':'b','k':'c','d':'d','ɛ':'e','f':'f','ɡ':'g','h':'h','ɪ':'i','l':'l','m':'m','n':'n','ɑ':'o','p':'p','s':'s','t':'t','ʌ':'u','ks':'x','ɔ':'aw','ʊ':'oo-short','uː':'oo-long','ʃ':'sh'}
export function sound([,ipa]){
 if(!units[ipa])throw Error('音素尚未收录')
 return 'unit-'+units[ipa]
}
export function ding(big=false){
 if(!soundLevel)return
 try{
  const ac=context()
  ;(big?[523,659,784,1047]:[659,880]).forEach((f,i)=>{
   const o=ac.createOscillator(),g=ac.createGain()
   const t=ac.currentTime+i*.105;o.frequency.value=f;g.gain.setValueAtTime(.001,t)
   g.gain.exponentialRampToValueAtTime(.085*soundLevel,t+.016);g.gain.exponentialRampToValueAtTime(.0001,t+.47)
   o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.48)
  })
 }catch{}
}
function rms(a){
 let sum=0
 for(const x of a)sum+=x*x
 return Math.sqrt(sum/a.length)
}
// Only check audibility and duration. No inference about which word was spoken.
export function audible(a,rate){
 let n=0,peak=0,loud=0,frame=Math.floor(rate*.02)
 for(let i=0;i<a.length;i+=frame){
  const power=rms(a.subarray(i,i+frame));peak=Math.max(power,peak)
  if(power>.007)n++
  if(power>.015)loud++
 }
 return n>=6&&loud>=2&&peak>=.018
}
export function check(b){
 if(!b||b.duration>10||b.duration<.15||!audible(b.getChannelData(0),b.sampleRate))
 throw Error('请靠近一点读出单词，录一段清晰的短语音（10 秒以内）。')
 return b
}
export async function loadTake(file){
 if(file.size>4000000)throw Error('请选择 4 MB 以内的短录音。')
 const ac=context()
 return check(await ac.decodeAudioData(await file.arrayBuffer()))
}
export function finishTake(){stopTake?.(true)}
export async function record(onStart,onLevel,guide=false){
 silence()
 const id=serial,ac=context()
 if(!navigator.mediaDevices?.getUserMedia)throw Error('当前浏览器不提供网页麦克风。请用微信右上角菜单在系统浏览器打开，或选择本机跟读录音。')
 const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
 if(id!==serial){mic.getTracks().forEach(t=>t.stop());return null}
 stream=mic
 try{
  await ac.resume()
  if(id!==serial){mic.getTracks().forEach(t=>t.stop());return null}
  const src=ac.createMediaStreamSource(mic),chunks=[]
  node=ac.createScriptProcessor(2048,1,1)
  let total=0,spoken=0,last=0
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>stopTake?.(true),4100)
   stopTake=save=>{
    clearTimeout(timer);stopTake=null
    node.onaudioprocess=null;node.disconnect();src.disconnect();node=null
    mic.getTracks().forEach(t=>t.stop());stream=null
    if(!save)return resolve(null)
    try{
     if(!total)throw Error('没有录到声音，请检查麦克风权限。')
     const b=ac.createBuffer(1,total,ac.sampleRate)
     let k=0;for(const a of chunks){b.copyToChannel(a,0,k);k+=a.length}
     resolve(check(b))
    }catch(e){reject(e)}
   }
   node.onaudioprocess=e=>{
    const a=new Float32Array(e.inputBuffer.getChannelData(0))
    const energy=rms(a)
    chunks.push(a);total+=a.length;onLevel(Math.min(1,energy*10))
    if(energy>.016){spoken+=a.length;last=total}
    if(!guide&&spoken>ac.sampleRate*.13&&total-last>ac.sampleRate*.78)stopTake?.(true)
   }
   src.connect(node);node.connect(ac.destination);onStart()
  })
 }catch(e){silence();throw e}
}

let soundLevel=.65,tone=0
const effects=new Set()
export function configureSound(level,theme){
 stopEffects()
 soundLevel=level;tone=theme
}
function stopEffects(){
 for(const note of effects)try{note.stop()}catch{}
 effects.clear()
}
export function starNote(index){
 if(!soundLevel)return
 try{
  const ac=context(),freq=(tone?[392,523,659]:[523,659,784])[index]
  const ring=(hz,amp,duration,offset,kind)=>{
   const osc=ac.createOscillator(),env=ac.createGain(),start=ac.currentTime+offset
   osc.type=kind;osc.frequency.value=hz
   if(tone)osc.frequency.exponentialRampToValueAtTime(hz*1.24,start+.085)
   env.gain.setValueAtTime(.0001,start)
   env.gain.exponentialRampToValueAtTime(amp*soundLevel,start+.018)
   env.gain.exponentialRampToValueAtTime(.0001,start+duration)
   osc.connect(env);env.connect(ac.destination)
   effects.add(osc);osc.onended=()=>{effects.delete(osc);osc.disconnect();env.disconnect()}
   osc.start(start);osc.stop(start+duration+.02)
  }
  ring(freq,.14,.42,0,tone?'triangle':'sine')
  ring(freq*(tone?1.5:2),.045,.26,.04,'sine')
  if(index===2)ring(freq*1.333,.055,.47,.115,'sine')
 }catch{}
}
