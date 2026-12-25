import {primeAudio} from './audio.mjs?v=10'
import './app.mjs?v=2'

const entry=document.getElementById('phone-entry')
const app=document.getElementById('app')
const status=document.getElementById('entry-status')
for(const [i,id] of ['choose-fox','choose-dragon'].entries()){
 const choice=document.getElementById(id)
 choice.disabled=false
 choice.addEventListener('click',()=>{
  try{primeAudio()}catch{}
  const mode=app.querySelector('[data-action="mode:'+i+'"]')
  if(!mode){status.textContent='课程没有载入，请刷新重试。';return}
  mode.click()
  entry.hidden=true
  app.hidden=false
  const title=app.querySelector('main')
  title?.setAttribute('tabindex','-1')
  title?.focus({preventScroll:true})
 })
}
status.textContent='不用登录。进度保存在当前手机浏览器；录音不上传。'

if('serviceWorker' in navigator&&location.protocol!=='file:'){
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('./sw.js',{scope:'./'})
   .then(()=>navigator.serviceWorker.ready)
   .then(reg=>reg.active?.postMessage({type:'WARM_CACHE'}))
   .catch(()=>{})
 },{once:true})
}
