// Dependency-free WASM code generator for the local audio renderer and template matcher.
// ABI uses byte offsets into exported memory. Browser and node share the same module.
import fs from 'node:fs'
const flat=x=>x.flat(Infinity),leb=n=>n<128?[n]:[128|(n&127),...leb(n>>>7)]
const vec=a=>[leb(a.length),a],blob=a=>vec(flat(a)),name=s=>vec([...Buffer.from(s)])
const sec=(id,a)=>[id,blob(a)],i=127,f=125
const get=n=>[32,n],set=n=>[33,n],tee=n=>[34,n],int=n=>[65,n],num=x=>[67,...new Uint8Array(Float32Array.of(x).buffer)]
const next=n=>[get(n),int(4),106,set(n)],read=n=>[get(n),42,2,0]
const repeat=(end,body)=>[2,64,3,64,get(0),get(end),79,13,1,body,next(0),12,0,11,11]
const funcs=[
 ['sum2',[i,i],[f],[[1,f]],[
  repeat(1,[get(2),read(0),read(0),148,146,set(2)]),get(2)]],
 ['peak',[i,i],[f],[[1,f]],[
  repeat(1,[get(2),read(0),139,151,set(2)]),get(2)]],
 ['distance',[i,i,i],[f],[[2,f]],[
  repeat(2,[get(3),read(0),read(1),147,tee(4),get(4),148,146,set(3),next(1)]),get(3)]],
 // Soft high-shelf tilt, static gain matching and peak protection.
 ['render',[i,i,f,f],[f],[[3,f]],[
  repeat(1,[get(0),read(0),tee(4),get(4),get(5),147,get(3),148,146,get(2),148,
   num(-.97),151,num(.97),150,tee(6),56,2,0,get(4),set(5)]),get(6)]]
]
const bytes=flat([[0,97,115,109,1,0,0,0],
 sec(1,vec(funcs.map(([,args,res])=>[96,vec(args),vec(res)]))),
 sec(3,vec(funcs.map((_,j)=>j))),sec(5,[1,1,2,128,4]),
 sec(7,vec([[name('memory'),2,0],...funcs.map(([k],j)=>[name(k),0,j])])),
 sec(10,vec(funcs.map(([k,args,res,locals,body])=>blob([vec(locals),body,11]))))])
const buf=Buffer.from(bytes)
new WebAssembly.Module(buf)
fs.writeFileSync(new URL('../dist/audio.wasm',import.meta.url),buf)
