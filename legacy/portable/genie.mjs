#!/usr/bin/env node
/** Standalone sampler and closed-set practice recognizer for Node 20+. */
import {readFile, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'

const root = new URL('../live/', import.meta.url)
const MAX = 1_400_000
const host = '127.0.0.1'
const help = `Genie Live portable · Node 20+
  node genie.mjs voices
  node genie.mjs sample VOICE INDEX LEVEL [NEW_OUTPUT.mp3]
  node genie.mjs identify [INPUT.wav]
  node genie.mjs serve [PORT]
INDEX is a line number, 0 to 6. LEVEL is 0 to 100, nearest recording wins.
Without file arguments, sample writes MP3 to stdout, identify reads WAV from stdin.
This edition matches seven fixed phrases only. No free speech transcription.`

class Problem extends Error {
  constructor(message,code=400) {super(message); this.code=code}
}
function check(ok, message, status) {
  if (!ok) throw new Problem(message,status)
}
function integer(value,max,tag) {
  check(typeof value==='string' && /^(0|[1-9][0-9]{0,4})$/.test(value)
    && Number(value)<=max,'Invalid '+tag)
  return Number(value)
}
function choose(bank,voice,index,level) {
  check(/^[a-z]{1,32}$/.test(voice) && Object.hasOwn(bank.voices,voice),'Unknown voice')
  const i=integer(index,bank.lines.length-1,'index')
  const value=integer(level,100,'level')
  const k=bank.levels.reduce((best,n,j) =>
    Math.abs(n-value)<Math.abs(bank.levels[best]-value) ? j : best,0)
  return {file:new URL('bank/'+voice+'-'+i+'-'+k+'.mp3',root),index:i,level:bank.levels[k]}
}

async function bounded(input) {
  const parts=[]
  let n=0
  // Do not destroy the socket when returning a request-size error.
  for await (const chunk of input.iterator({destroyOnReturn:false})) {
    n+=chunk.length
    check(n<=MAX,'WAV exceeds input limit',413)
    parts.push(chunk)
  }
  return Buffer.concat(parts,n)
}

function decode(wav) {
  const err='Expected a PCM16 mono or stereo WAV at 8–48 kHz'
  const tag=i=>wav.toString('latin1',i,i+4)
  const u16=i=>wav.readUInt16LE(i),u32=i=>wav.readUInt32LE(i)
  check(wav.length>=44 && tag(0)==='RIFF' && tag(8)==='WAVE',err)
  const size=u32(4)
  // FFmpeg uses unknown lengths for WAV files written to pipes.
  check(size===0xffffffff || size+8===wav.length,'Invalid RIFF size')
  let sr,channels,raw
  let p=12
  while (p+8<=wav.length) {
    const name=tag(p)
    let n=u32(p+4)
    p+=8
    if (name==='data' && n===0xffffffff && size===0xffffffff) n=wav.length-p
    check(n<=wav.length-p,'Incomplete WAV chunk')
    if (name==='fmt ') {
      check(!sr && n>=16 && u16(p)===1 && u16(p+14)===16,err)
      channels=u16(p+2);sr=u32(p+4)
      check((channels===1 || channels===2) && sr>=8000 && sr<=48000 &&
            u16(p+12)===2*channels && u32(p+8)===sr*2*channels,err)
    } else if (name==='data') {
      check(sr && !raw && n%(2*channels)===0,err)
      raw=wav.subarray(p,p+n)
    }
    p+=n+(n%2)
  }
  check(p===wav.length && raw,err)
  const frames=raw.length/(channels*2)
  check(frames>=sr && frames<=sr*7,'Record one line lasting 1 to 7 seconds',frames>sr*7?413:400)
  const mono=new Float32Array(frames)
  for(let i=0,j=0;i<frames;i++,j+=2*channels) {
    mono[i]=channels===1 ? raw.readInt16LE(j)/32768 :
      (raw.readInt16LE(j)+raw.readInt16LE(j+2))/65536
  }
  return {mono,sr}
}

export async function engine() {
  const bank=JSON.parse(await readFile(new URL('bank.json',root),'utf8'))
  const catalog={version:1,scope:'seven-lines',
    voices:Object.entries(bank.voices).map(([id,name])=>({id,name})),
    levels:bank.levels, lines:bank.lines.map((text,index)=>({index,text}))}
  // A fixed bundled JS module. No input can choose a module name or code to load.
  await import('../recognizer/matcher.js')
  const classify=globalThis.genieMatch
  if (typeof classify!=='function' || bank.lines.length!==7) throw Error('Missing matcher')
  return {
    catalog,
    async sample(voice,index,level) {
      const {file,index:i,level:l}=choose(bank,voice,index,level)
      return {voice,index:i,level:l,bytes:await readFile(file)}
    },
    identify(wav) {
      check(wav.length<=MAX,'WAV exceeds input limit',413)
      const {mono,sr}=decode(wav)
      const {index,reason,score,gap}=classify(mono,sr)
      return {scope:'seven-lines',accepted:index!==-1,index,
        text:index===-1?null:bank.lines[index],reason,score,gap}
    }
  }
}

export function serve(runtime,port=8766) {
  const server=createServer({maxHeaderSize:8192,headersTimeout:6000,requestTimeout:12000,
    connectionsCheckingInterval:1000,keepAliveTimeout:2500},async (req,res)=>{
    const send=(code,object)=>{
      if (res.destroyed || res.headersSent) return
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(object)+'\n')
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
    try {
      const headers=req.headersDistinct, actual=server.address().port
      const authority=req.headers.host
      check(req.socket.remoteAddress===host && headers.host?.length===1 &&
        [host+':'+actual,'localhost:'+actual].includes(authority),'Host rejected',403)
      check(!headers.origin || (headers.origin.length===1 && headers.origin[0]==='http://'+authority),
            'Origin rejected',403)
      check(!headers['sec-fetch-site'] || ['same-origin','none'].includes(req.headers['sec-fetch-site']),
            'Cross-origin request rejected',403)
      check(req.url.startsWith('/') && !req.url.startsWith('//') && !req.url.includes('\\') &&
        !req.url.includes('#') && req.url.length<=768,'Invalid request path')
      const [path]=req.url.split('?')
      check(['/v1/voices','/v1/sample','/v1/identify'].includes(path),'Unknown route',404)
      check(req.method===(path==='/v1/identify'?'POST':'GET'),'Wrong method',405)
      if (path==='/v1/sample') {
        const q=new URL(req.url,'http://'+authority).searchParams
        check(q.size===3 && ['voice','index','level'].every(k=>q.has(k)),'Supply voice, index and level')
        const s=await runtime.sample(q.get('voice'),q.get('index'),q.get('level'))
        res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':s.bytes.length,
            'X-Genie-Voice':s.voice,'X-Genie-Index':s.index,'X-Genie-Level':s.level})
        return res.end(s.bytes)
      }
      check(req.url===path,'Unexpected query')
      if (path==='/v1/voices') return send(200,runtime.catalog)
      check(!headers['content-encoding'] && headers['content-type']?.length===1 &&
        ['audio/wav','audio/x-wav'].includes(req.headers['content-type'].split(';')[0].trim().toLowerCase()),
        'Send uncompressed audio/wav',415)
      check(Number(req.headers['content-length']||0)<=MAX,'WAV exceeds input limit',413)
      send(200,runtime.identify(await bounded(req)))
    } catch (err) {
      if (!res.headersSent) res.setHeader('Connection','close')
      if (err instanceof Problem) send(err.code,{error:err.message})
      else send(500,{error:'Local engine unavailable'})
    }
  })
  server.maxConnections=16
  server.maxRequestsPerSocket=100
  return server.listen(port,host)
}

async function main([cmd,...args]) {
  if (!cmd || cmd==='--help' || cmd==='help') return console.log(help)
  check(Number(process.versions.node.split('.')[0])>=20,'Use Node.js 20 or later')
  const runtime=await engine()
  if (cmd==='voices' && !args.length) return console.log(JSON.stringify(runtime.catalog,null,2))
  if (cmd==='sample' && [3,4].includes(args.length)) {
    const sample=await runtime.sample(...args.slice(0,3))
    if (args[3]) return writeFile(args[3],sample.bytes,{flag:'wx',mode:0o600})
    check(!process.stdout.isTTY,'Redirect to an MP3 file or supply a new output path')
    process.stdout.write(sample.bytes)
    return
  }
  if (cmd==='identify' && args.length<=1) {
    const src=args[0] && args[0]!=='-' ? (await import('node:fs')).createReadStream(args[0]) : process.stdin
    try {
      console.log(JSON.stringify(runtime.identify(await bounded(src))))
    } finally {
      src.destroy()
    }
    return
  }
  if (cmd==='serve' && args.length<=1) {
    const port=integer(args[0]??'8766',65535,'port')
    check(port>0,'Invalid port')
    const server=serve(runtime,port)
    server.on('listening',()=>console.error('Genie portable · http://'+host+':'+port+'/v1/voices'))
    server.on('error',()=>{console.error('Cannot listen on this port');process.exitCode=1})
    return
  }
  throw new Problem(help)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  main(process.argv.slice(2)).catch(error=>{
    console.error(error instanceof Problem?error.message:
      error.code==='EEXIST'?'Output already exists':'Unable to read or write assets. Check the extracted package and file paths.')
    process.exitCode=1
  })
}
