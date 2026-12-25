import {context} from './audio.mjs?v=10'
export const prompts={
 parts:'点一点，听听它的声音吧！',
 blend:'把声音连起来，读一读吧！',
 picture:'听一听，是哪张图呢？',
 choose:'听开头，选出对应的字母吧！',
 spell:'按顺序点字母，拼一拼吧！',
 challenge:'听一听，拼出这个词吧！'
}
// Only save an adult's prompt after the explicit Save action. No lesson
// microphone take, recording history or raw audio is sent to a server.
const prefix='kep.misty.cue.'
const custom=new Map()
export function hasGuide(id){
 try{return !!localStorage.getItem(prefix+id)}catch{return false}
}
export function resetGuide(id){
 localStorage.removeItem(prefix+id)
 custom.delete(id)
}
export function saveGuide(id,buffer){
 if(!Object.hasOwn(prompts,id))return
 const input=buffer.getChannelData(0),stride=Math.max(1,Math.floor(buffer.sampleRate/20000))
 const pcm=new Int16Array(Math.ceil(input.length/stride))
 for(let i=0;i<pcm.length;i++){
  let total=0
  for(let k=0;k<stride;k++)total+=input[stride*i+k]||0
  pcm[i]=Math.round(32767*Math.max(-1,Math.min(1,total/stride)))
 }
 let binary=''
 const data=new Uint8Array(pcm.buffer)
 for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192))
 localStorage.setItem(prefix+id,JSON.stringify([buffer.sampleRate/stride,btoa(binary)]))
 custom.delete(id)
}
export function voice(id){
 if(custom.has(id))return custom.get(id)
 try{
  const val=localStorage.getItem(prefix+id)
  if(val){
   const [rate,encoded]=JSON.parse(val),bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
   const pcm=new Int16Array(bytes.buffer)
   if(rate>=8000&&rate<=48000&&pcm.length>0&&pcm.length<=rate*6){
    const b=context().createBuffer(1,pcm.length,rate)
    b.copyToChannel(Float32Array.from(pcm,x=>x/32768),0)
    custom.set(id,b);return b
   }
  }
 }catch{}
 return 'cue-'+id
}
