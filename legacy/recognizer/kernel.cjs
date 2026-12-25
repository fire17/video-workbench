/* Build the inner band of the DTW alignment kernel from standard WASM MVP instructions.
   Uses a single fixed page of memory. Maximum input and template length 388 frames.
   Params in bytes: input row, template row, previous DP cell, output cell, stop output.
   Absolute cost is bounded by 776 * (13 * 254^2 + 1360) and fits a signed int. */
const flat=x=>x.flat(Infinity)
const u=n=>n<128?[n]:[128|(n&127),...u(n>>>7)]
const lit=n=>n<64?[65,n]:[65,128|(n&127),n>>7]
const blob=a=>[u(flat(a).length),a],sec=(i,a)=>[i,blob(a)]
const str=s=>blob([...Buffer.from(s)])
const load=(i,j)=>[32,i,44,0,j],word=(a,n)=>[32,a,40,2,n]
const advance=(a,n)=>[32,a,lit(n),106,33,a],local=i=>[32,i]
const min=(x,y)=>[local(x),local(y),local(x),local(y),73,27]
const sum13=Array.from({length:13},(_,k)=>[load(0,k),load(1,k),107,34,5,32,5,108,k?[106]:[]])
const block=[
 1,4,127, // four i32 temporaries
 2,64,3,64,
 local(3),local(4),79,13,1,
 sum13,33,6,
 word(2,0),local(6),106,33,7, // predecessor on the diagonal
 word(2,4),33,5,word(3,0),33,8,
 min(5,8),lit(1360),106,33,5,
 local(3),min(5,7),local(6),106,54,2,4,
 advance(1,13),advance(2,4),advance(3,4),12,0,11,11,11]
const bytes=Buffer.from(flat([[0,97,115,109,1,0,0,0],
 sec(1,[1,96,5,127,127,127,127,127,0]),sec(3,[1,0]),sec(5,[1,1,1,1]),
 sec(7,[2,str('memory'),2,0,str('row'),0,0]),sec(10,[1,blob(block)])]))
new WebAssembly.Module(bytes)
module.exports=bytes
