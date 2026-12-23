import create,{useFiles} from './speech.mjs'
import {prepare,similarity,mono} from './features.mjs'
import {words} from '../lesson.mjs'
const vocabulary=words.map(w=>w.key)
const binary=['mdef','means','variances','transition_matrices','sendump']
const files=[...binary,'feat_params.json','dict.txt','noisedict.txt']
const local=async path=>{
 const resp=await fetch(new URL(path,import.meta.url))
 if(!resp.ok)throw Error('Missing asset')
 return resp.arrayBuffer()
}
export async function openRecognizer(read=local){
 const data=new Map()
 await Promise.all(files.concat('templates.json','contrasts.json','exemplars.json').map(async name=>{
  const path=files.includes(name)?'en-us/'+name+(binary.includes(name)?'.bin':''):name
  try{data.set(name,await read(path))}
  catch(e){if(!['contrasts.json','exemplars.json'].includes(name))throw e}
 }))
 const text=name=>new TextDecoder().decode(data.get(name))
 const terms=text('dict.txt').trim().split('\n').map(line=>line.split(' ')[0]).filter(w=>/^[a-z]+$/.test(w))
 if(!vocabulary.every(w=>terms.includes(w)))throw Error('Incomplete vocabulary')
 const base=JSON.parse(text('templates.json'))
 if(data.has('exemplars.json')){
  const {bank}=JSON.parse(text('exemplars.json'))
  for(const term of vocabulary)if(bank[term])base[term].push(...bank[term])
 }
 // Extra voice references only for exercises with a corresponding set
 // of confusable words. Keep all competing labels and the base examples.
 const expanded=new Map()
 let references={}
 // Do not block a lesson if these optional examples are unavailable.
 try{if(data.has('contrasts.json'))references=JSON.parse(text('contrasts.json'))}catch{}
 for(const [target,additions] of Object.entries(references)){
  const combined={...base}
  for(const [term,clips] of Object.entries(additions))combined[term]=[...(base[term]||[]),...clips]
  expanded.set(target,combined)
 }
 useFiles(name=>{if(!data.has(name))throw Error('Missing: '+name);return new Response(data.get(name))})
 const engine=await create({modelBase:'model/',wasmBinary:new Uint8Array(0)})
 const decoder=new engine.Decoder({samprate:16000,loglevel:'ERROR'})
 await decoder.initialize()
 decoder.set_grammar('#JSGF V1.0; grammar lesson; public <say> = '+terms.join(' | ')+';')
 data.clear()
 function decode(clean){
  const audio=new Float32Array(clean.length+4800)
  audio.set(clean,2400)
  decoder.start()
  try{decoder.process_audio(audio,false,true)}finally{decoder.stop()}
  const word=decoder.get_text().trim().split('(')[0]
  return word
 }
 return function evaluate(raw,rate,target){
  if(!vocabulary.includes(target)||!Number.isFinite(rate)||rate<8000||rate>192000)throw Error('Bad input')
  const utterance=prepare(raw,rate)
  if(!utterance)return {reason:'unclear'}
  const {clean,features,duration,clipped}=utterance
  // Neither recognition pass is primed with the expected answer. Other words
  // and close distractors compete under the same grammar.
  const heard=decode(clean)
  const shifted=decode(mono(clean,13800))
  const bank=expanded.get(target)||base
  const scores=similarity(features,bank)
  // Compare a lower-pitch version as well. A changed pitch alone should
  // not cost a child the word. Use a single winner across all references.
  if(scores[0][1]>.055){
   // Resample directly from the original take to preserve the high-frequency
   // onset in fricatives, especially the s in sat.
   for(const factor of [.8625,.775]){
    const shiftedExample=prepare(raw,rate*factor)
    if(!shiftedExample)continue
    for(const [word,cost] of similarity(shiftedExample.features,bank)){
     const entry=scores.find(([w])=>w===word)
     entry[1]=Math.min(entry[1],cost+.012)
    }
   }
   scores.sort((a,b)=>a[1]-b[1])
  }
  const [nearest,best]=scores[0]
  const gap=scores[1][1]-best, distance=scores.find(([w])=>w===target)[1]
  const direct=heard===target, second=shifted===target
  const near=nearest===target
  const strongMatch=near&&((best<.102&&gap>.03)||(best<.14&&gap>.09))
  const clearlyDifferent=!near&&best<.083&&gap>.035
  // A clear lead over the expanded neighborhood can support two stars
  // despite an uncertain ASR pass. Keep explicit vowel confusions separate.
  const contrastMatch=expanded.has(target)&&near&&best<.39&&gap>.02&&
    heard!=='bowl'&&shifted!=='bowl'&&duration<1.32
  const matched=!clearlyDifferent&&(strongMatch||contrastMatch||direct||(second&&(near||distance<.36||distance-best<.08)))
  // Model agreement and spectral fit are measures of exercise similarity,
  // not a calibrated native-speaker accent or per-phoneme score.
  let stars=1
  if(matched){
   const certain=(strongMatch&&best<.035)||(direct&&(second||near)&&distance<.405&&distance-best<.09)
   stars=certain&&clipped<.012&&duration<1.32?3:2
  }
  return {stars,target,method:'acoustic-v1'}
 }
}
