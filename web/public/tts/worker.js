import {build} from './loader.js'
let engine,jobs=Promise.resolve()
self.onmessage=({data:{id,op,text}})=>{
 jobs=jobs.then(async()=>{
   try{
     if(op==='load'){
       engine??=await build(progress=>postMessage({progress,id}))
       postMessage({id,result:true})
     }else if(op==='synth'&&engine){
       const result=await engine.synth(text)
       postMessage({id,result},[result.pcm.buffer])
     }else throw Error('הקול העברי אינו זמין')
   }catch(e){postMessage({id,error:op==='synth'?'הפקת הדיבור נכשלה':String(e.message||e).slice(0,140)})}
 })
}
