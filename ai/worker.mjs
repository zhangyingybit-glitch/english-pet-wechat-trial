import {openRecognizer} from './recognize.mjs?v=4'
const ready=openRecognizer()
ready.then(()=>postMessage({ready:true}),()=>postMessage({failed:true}))
onmessage=async({data:{raw,rate,target}})=>{
 try{
  const grade=(await ready)(raw,rate,target)
  postMessage({grade})
 }catch{postMessage({failed:true})}
 finally{raw.fill(0)}
}
