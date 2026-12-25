import {build} from './core.js'
let net,queue=Promise.resolve()
self.onmessage=({data:{op,id,pcm,final}})=>{
 queue=queue.then(async()=>{
   let result
   try{
     if(op==='load'){net??=await build(progress=>postMessage({progress,id}));result=true}
     else if(!net)throw Error('יש לטעון את זיהוי הדיבור')
     else if(op==='reset')net.reset()
     else if(op==='probe')result=net.probe(pcm)
     else if(op==='feed')result=net.feed(pcm,final)
     else if(op==='transcribe')result=net.transcribe(pcm)
     else throw Error('פעולה לא נתמכת')
     postMessage({id,result})
   }catch(e){postMessage({id,error:String(e.message||e).slice(0,140)})}
 })
}
