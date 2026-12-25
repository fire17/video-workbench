/** Black-box checks using bundled MP3s. FFmpeg is used only to prepare recognition inputs. */
import {strict as assert} from 'node:assert'
import {once} from 'node:events'
import {request} from 'node:http'
import {readFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {engine,serve} from './genie.mjs'
const runtime=await engine()
const server=serve(runtime,0)
await once(server,'listening')
const port=server.address().port
const origin='http://127.0.0.1:'+port
function call(path,status=200,data,headers={},method=data?'POST':'GET') {
  return new Promise((resolve,reject)=>{
    const r=request({host:'127.0.0.1',port,method,path,headers:{...(data?{'Content-Type':'audio/wav'}:{}),...headers}},res=>{
      const chunks=[]
      res.on('data',c=>chunks.push(c))
      res.on('error',reject)
      res.on('end',()=>{
        const bytes=Buffer.concat(chunks)
        if (res.statusCode!==status || res.headers['access-control-allow-origin']) {
          return reject(Error('Unexpected response '+res.statusCode+' for '+path))
        }
        resolve({bytes,headers:res.headers})
      })
    })
    r.on('error',reject)
    r.end(data)
  })
}
function decode(mp3,rate,channels) {
  const r=spawnSync('ffmpeg',['-v','error','-nostdin','-i','pipe:0','-f','wav','-c:a','pcm_s16le',
      '-ar',String(rate),'-ac',String(channels),'pipe:1'],{input:mp3,maxBuffer:2000000})
  assert.equal(r.status,0,r.stderr?.toString())
  return r.stdout
}
const cli=(args,input)=>spawnSync(process.execPath,[fileURLToPath(new URL('genie.mjs',import.meta.url)),...args],{input,maxBuffer:2000000})
try {
  const catalog=JSON.parse((await call('/v1/voices')).bytes)
  assert.deepEqual(JSON.parse(cli(['voices']).stdout),catalog)
  assert.equal(catalog.voices.length,15)
  let verified=0
  for (const {id} of catalog.voices) for (const {index} of catalog.lines) for (const [k,level] of catalog.levels.entries()) {
    const {bytes,headers}=await call('/v1/sample?voice='+id+'&index='+index+'&level='+level)
    assert.equal(headers['content-type'],'audio/mpeg')
    assert.equal(headers['x-genie-level'],String(level))
    const wanted=await readFile(new URL('../live/bank/'+id+'-'+index+'-'+k+'.mp3',import.meta.url))
    assert.deepEqual(bytes,wanted)
    verified++
  }
  console.log('HTTP asset bytes verified',verified)
  let matches=0
  for (const {index} of catalog.lines) {
    const source=cli(['sample','yael',String(index),'90'])
    assert.equal(source.status,0)
    assert.deepEqual(source.stdout,(await call('/v1/sample?voice=yael&index='+index+'&level=97')).bytes)
    const sr=[8000,16000,22050,24000,32000,44100,48000][index]
    const wav=decode(source.stdout,sr,1+index%2)
    const match=JSON.parse((await call('/v1/identify',200,wav,{Origin:origin})).bytes)
    assert.equal(match.index,index)
    assert.equal(match.text,catalog.lines[index].text)
    assert.deepEqual(JSON.parse(cli(['identify'],wav).stdout),match)
    matches++
    if (!index) {
      const silent=Buffer.from(wav)
      silent.fill(0,wav.indexOf('data')+8)
      const abstain=JSON.parse((await call('/v1/identify',200,silent)).bytes)
      assert.equal(abstain.index,-1)
      assert.equal(abstain.text,null)
      const short=wav.subarray(0,500)
      await call('/v1/identify',400,short)
      const long=Buffer.concat([wav,Buffer.alloc(140000)])
      await call('/v1/identify',413,long)
    }
  }
  console.log('Matched all seven MP3 to WAV inputs via CLI and HTTP',matches)
  assert.equal(cli(['sample','bad','1','22']).status,1)
  assert.equal(cli(['identify'],Buffer.from('bad')).status,1)
  await call('/v1/voices',403,null,{Origin:'null'})
  await call('/v1/voices',403,null,{Host:'example.invalid'})
  await call('/v1/voices',403,null,{Origin:'https://example.invalid'})
  await call('/v1/voices',403,null,{'Sec-Fetch-Site':'cross-site'})
  await call('/v1/voices?extra=1',400)
  await call('/v1/sample?voice=..%2F&index=1&level=50',400)
  await call('/v1/sample?voice=constructor&index=1&level=50',400)
  await call('/v1/sample?voice=noa&index=7&level=50',400)
  await call('/v1/sample?voice=noa&index=0&level=101',400)
  await call('/v1/sample?voice=noa&index=1&level=50&index=1',400)
  await call('/v1/identify',415,Buffer.from('test'),{'Content-Type':'text/plain'})
  await call('/v1/identify',400,Buffer.from('test'))
  await call('/v1/identify',413,Buffer.alloc(1400001))
  await call('/v1/identify',405)
  await call('/v1/voices',405,null,{},'OPTIONS')
  await call('/.git/config',404)
  console.log('Silence, bounds, malformed WAV, route, Host and Origin checks passed')
} finally {
  server.close()
  server.closeAllConnections()
}
