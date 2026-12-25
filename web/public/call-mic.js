// One worklet clock for both the actual microphone and synthesized audio.
class CallMic extends AudioWorkletProcessor{
 constructor(){super();this.frame=new Float32Array(960);this.offset=0}
 process(inputs,outputs){
  const x=inputs[0]?.[0],ref=inputs[1]?.[0]
  const n=x?.length??ref?.length??outputs[0][0].length
  for(let k=0;k<n;k++){
   this.frame[this.offset]=x?.[k]??0
   this.frame[480+this.offset]=ref?.[k]??0
   if(++this.offset===480){this.port.postMessage(this.frame,[this.frame.buffer]);this.frame=new Float32Array(960);this.offset=0}
  }
  return true
 }
}
registerProcessor('live-input',CallMic)
