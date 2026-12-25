// Execute the release as a plain script, with the same API as a browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto')
const code=fs.readFileSync('matcher.js','utf8'),context={window:{},atob}
vm.runInNewContext(code,context)
const match=context.window.genieMatch
assert.equal(typeof match,'function')
for(const [samples,rate] of [[null,8000],[{},16000],[new Float32Array(4000),16000],[new Float32Array(16000),16000],[new Float32Array(240000),8000],[new Float32Array(16000).fill(NaN),16000]])assert.equal(match(samples,rate).index,-1)
const cache=process.argv[2]||'cache'
for(let i=0;i<7;i++){
    const buf=fs.readFileSync(cache+'/lily-'+i+'-0.pcm')
    const x=Float32Array.from(new Int16Array(buf.buffer,buf.byteOffset,buf.length/2),n=>n/32768)
    assert.equal(match(x,16000).index,i)
}
let output={sha256:crypto.createHash('sha256').update(code).digest('hex'),bytes:Buffer.byteLength(code),results:{}}
for(let phase of ['dev','test']){
    const rows=JSON.parse(fs.readFileSync(phase+'.json','utf8'))
    const positives=rows.filter(r=>r.mode==='clean'&&r.expected>=0)
    const voices=[...new Set(positives.map(r=>r.key.split('-')[0]))]
    assert.equal(voices.length,phase==='dev'?2:5)
    assert(positives.length===voices.length*21)
    assert(!voices.some(k=>'adam ariel david emma ethan noa shira tamar'.split(' ').includes(k)))
    const groups={}
    for(let r of rows){
        let k=(r.expected<0?'reject ':'recognize ')+r.mode
        const z=groups[k]??={total:0,correct:0,missed:0,wrong:0}
        z.total++
        if(r.expected===r.index)z.correct++
        else if(r.index===-1)z.missed++
        else z.wrong++
    }
    assert.equal(groups['recognize clean'].correct,positives.length)
    assert.equal(groups['reject clean'].wrong,0)
    assert.equal(groups['reject clean'].total,phase==='dev'?35:49)
    const disjoint=rows.filter(r=>r.mode==='clean'&&r.expected<0&&!['other_cake-new','other_door-base'].includes(r.key))
    if(phase==='test'){
        assert.equal(disjoint.length,47)
        assert(disjoint.every(r=>r.index===-1))
    }
    const times=positives.map(r=>r.ms).sort((a,b)=>a-b)
    output.results[phase]={voices,cleanMedianMs:times[Math.round(.5*(times.length-1))],cleanP95Ms:times[Math.round(.95*(times.length-1))],groups}
}
fs.writeFileSync('metrics.json',JSON.stringify(output,null,2)+'\n')
console.log('script, interface, signal, duration, split checks passed')
