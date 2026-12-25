import {Blue} from './engine.mjs'
const blue=new Blue()
let chain=Promise.resolve()
self.onmessage=({data:{kind,id,text,voice}})=>{
 chain=chain.then(async()=>{
   try{
     if(kind==='load'){
       await blue.load(progress=>self.postMessage({id,progress}))
       self.postMessage({id})
     }else{
       const result=await blue.synth(text,voice)
       self.postMessage({id,result},[result.pcm.buffer])
     }
   }catch(e){
     const error=e.message?.match(/^[א-ת]/)?e.message:'עיבוד הקול נכשל. בדקו זיכרון פנוי וחיבור לרשת.'
     self.postMessage({id,error})
   }
 })
}
