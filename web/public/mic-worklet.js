class Capture extends AudioWorkletProcessor{
 constructor(){super();this.x=new Float32Array(2048);this.i=0}
 process(inputs){
  const f=inputs[0][0]
  if(f)for(let i=0;i<f.length;i++){
    this.x[this.i++]=f[i]
    if(this.i===2048){this.port.postMessage(this.x,[this.x.buffer]);this.x=new Float32Array(2048);this.i=0}
  }
  return true
 }
}
registerProcessor('genie-capture',Capture)
