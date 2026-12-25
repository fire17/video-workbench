'use strict'
let installEvent
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e})
document.getElementById('install').onclick=async()=>{
 if(installEvent){await installEvent.prompt();installEvent=null}
 else document.getElementById('info').showModal()
}
const offlineInfo=s=>document.getElementById('cached').textContent=s
const swReady='serviceWorker' in navigator?navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>null):Promise.resolve(null)
document.getElementById('cache').onclick=async function(){
 this.disabled=true; document.getElementById('forget').disabled=true
 try{
  if(!await swReady)throw Error()
  const {active}=await Promise.race([navigator.serviceWorker.ready,new Promise((_,rej)=>setTimeout(rej,7000))])
  if(!active)throw Error()
  const pipe=new MessageChannel()
  pipe.port1.onmessage=({data})=>{offlineInfo(data.text);if(data.done){this.disabled=false; document.getElementById('forget').disabled=false;pipe.port1.close()}}
  offlineInfo('מתחילים לשמור…')
  active.postMessage('pack',[pipe.port2])
 }catch{this.disabled=false; document.getElementById('forget').disabled=false;offlineInfo('השמירה אינה זמינה כאן. אפשר להמשיך להאזין בחיבור לרשת.')}
}
document.getElementById('forget').onclick=async()=>{
 try{for(const k of await caches.keys())if(k.startsWith('genie-web-'))await caches.delete(k)
 offlineInfo('המטמון של האולפן נמחק.')}catch{offlineInfo('הדפדפן אינו מאפשר ניהול מטמון.')}
}
