// Local-only sound. We keep one short take in RAM until it is graded or discarded.
let ctx,active,serial=0,stream,node,stopTake
let takeUrl=null,takeAudio=null,stopTakePlay=null,takeToken=0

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
function stopTakePlayback(){
 if(stopTakePlay){const fn=stopTakePlay;stopTakePlay=null;fn(false)}
 if(takeAudio){
  try{takeAudio.pause();takeAudio.removeAttribute('src');takeAudio.load()}catch{}
  takeAudio=null
 }
}
export function zeroBuffer(buffer){
 if(!buffer||typeof buffer.numberOfChannels!=='number')return
 for(let c=0;c<buffer.numberOfChannels;c++){
  try{buffer.getChannelData(c).fill(0)}catch{}
 }
}
// Encode mono Float32 PCM into a standard 16-bit RIFF/WAVE Uint8Array in RAM.
export function encodeWav(samples,sampleRate){
 const rate=Math.max(8000,Math.round(sampleRate||16000))
 const len=samples?.length||0
 const dataSize=len*2
 const buf=new ArrayBuffer(44+dataSize)
 const view=new DataView(buf)
 const writeStr=(offset,str)=>{for(let i=0;i<str.length;i++)view.setUint8(offset+i,str.charCodeAt(i))}
 writeStr(0,'RIFF')
 view.setUint32(4,36+dataSize,true)
 writeStr(8,'WAVE')
 writeStr(12,'fmt ')
 view.setUint32(16,16,true)
 view.setUint16(20,1,true)
 view.setUint16(22,1,true)
 view.setUint32(24,rate,true)
 view.setUint32(28,rate*2,true)
 view.setUint16(32,2,true)
 view.setUint16(34,16,true)
 writeStr(36,'data')
 view.setUint32(40,dataSize,true)
 for(let i=0;i<len;i++){
  const clamped=Math.max(-1,Math.min(1,samples[i]))
  view.setInt16(44+i*2,clamped<0?Math.round(clamped*32768):Math.round(clamped*32767),true)
 }
 return new Uint8Array(buf)
}
export function clearTake(){
 takeToken++
 stopTakePlayback()
 if(takeUrl){
  try{URL.revokeObjectURL(takeUrl)}catch{}
  takeUrl=null
 }
}
export function saveTake(buffer){
 clearTake()
 if(!buffer||!buffer.length||buffer.duration>10)return false
 let wavBytes=null
 try{
  const pcm=buffer.getChannelData(0)
  wavBytes=encodeWav(pcm,buffer.sampleRate)
  const blob=new Blob([wavBytes],{type:'audio/wav'})
  takeUrl=URL.createObjectURL(blob)
  return true
 }catch{
  clearTake()
  return false
 }finally{
  if(wavBytes)wavBytes.fill(0)
 }
}
export function hasTake(){return Boolean(takeUrl)}
export function playTake(onReady){
 silence()
 if(!takeUrl)return Promise.reject(Error('还没有可回放的录音。'))
 const token=serial,playId=++takeToken
 return new Promise((resolve,reject)=>{
  const el=new Audio(takeUrl)
  el.preload='auto'
  takeAudio=el
  let settled=false
  const finish=(ok,err)=>{
   if(settled)return
   settled=true
   clearTimeout(timer)
   if(stopTakePlay===abort)stopTakePlay=null
   el.onended=el.onerror=el.onplaying=null
   if(takeAudio===el)takeAudio=null
   try{el.pause();el.removeAttribute('src');el.load()}catch{}
   if(err)reject(err)
   else resolve(Boolean(ok)&&token===serial&&playId===takeToken)
  }
  const abort=()=>finish(false)
  stopTakePlay=abort
  const timer=setTimeout(()=>finish(false,Error('回放超时，请检查手机音量后重试。')),15000)
  el.onplaying=()=>{if(token===serial&&playId===takeToken)onReady?.()}
  el.onended=()=>finish(true)
  el.onerror=()=>finish(false,Error('暂时无法播放刚才的录音。'))
  const p=el.play()
  if(p&&typeof p.catch==='function')p.catch(e=>finish(false,e))
 })
}
if(typeof window!=='undefined'){
 window.addEventListener('pagehide',clearTake)
}
export function silence(){
 serial++
 stopEffects()
 stopTakePlayback()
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
 if(!b||b.duration>10||b.duration<.15||!audible(b.getChannelData(0),b.sampleRate)){
  const err=Error('请靠近一点读出单词，录一段清晰的短语音（10 秒以内）。')
  err.code='TOO_QUIET'
  throw err
 }
 return b
}
export async function loadTake(file){
 clearTake()
 if(file.size>4000000)throw Error('请选择 4 MB 以内的短录音。')
 const ac=context()
 const b=await ac.decodeAudioData(await file.arrayBuffer())
 if(b.duration<=10)saveTake(b)
 try{return check(b)}catch(e){zeroBuffer(b);throw e}
}
export function finishTake(){stopTake?.(true)}
export async function record(onStart,onLevel,guide=false){
 silence()
 if(!guide)clearTake()
 const id=serial,ac=context()
 if(!navigator.mediaDevices?.getUserMedia){
  const err=Error('当前浏览器不提供网页麦克风。请用微信右上角菜单在系统浏览器打开，或选择本机跟读录音。')
  err.code='MIC_UNAVAILABLE'
  throw err
 }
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
    if(!save){
     for(const a of chunks)a.fill(0)
     chunks.length=0
     return resolve(null)
    }
    let b=null
    try{
     if(!total){
      const err=Error('没有录到声音，请检查麦克风权限。')
      err.code='EMPTY_TAKE'
      throw err
     }
     b=ac.createBuffer(1,total,ac.sampleRate)
     let k=0;for(const a of chunks){b.copyToChannel(a,0,k);k+=a.length;a.fill(0)}
     chunks.length=0
     if(!guide&&b.duration<=10)saveTake(b)
     resolve(check(b))
    }catch(e){
     for(const a of chunks)a.fill(0)
     chunks.length=0
     if(b)zeroBuffer(b)
     reject(e)
    }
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
