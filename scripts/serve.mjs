// Loopback server for the exported static app. No network proxy or secrets.
import http from 'node:http'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
const root = await realpath(fileURLToPath(new URL('../web/public/', import.meta.url)))
const home = fileURLToPath(new URL('../web/studio.html', import.meta.url))
const types = {
  '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
  '.css':'text/css', '.html':'text/html', '.txt':'text/plain',
  '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json', '.png':'image/png',
  '.wasm':'application/wasm', '.wav':'audio/wav', '.mp3':'audio/mpeg'
}
export function createServer() {
  return http.createServer(async (req,res) => {
    const port = req.socket.localPort
    const finish = (code,body='') => {
      res.statusCode=code
      res.end(body)
    }
    res.setHeader('Cross-Origin-Opener-Policy','same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy','credentialless')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-cache')
    res.setHeader('Content-Security-Policy',"frame-ancestors 'none'")
    if (!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)) return finish(403)
    if (!['GET','HEAD'].includes(req.method)) return finish(405)
    try {
      const name = decodeURIComponent(req.url.split('?')[0])
      if (name === '/api/voice') {
        res.setHeader('Content-Type','application/json')
        res.setHeader('Cache-Control','no-store')
        return finish(200,JSON.stringify({ready:false,voices:[]}))
      }
      if (!name.startsWith('/') || /[\\\\\x00]/.test(name) || name.split('/').some(s=>s.startsWith('.'))) return finish(404)
      const index=['/','/index.html','/studio.html'].includes(name)
      const file=index?home:await realpath(root+name)
      if (!index && !file.startsWith(root+sep)) return finish(404)
      const info=await stat(file)
      const mime=types[extname(file)]
      if (!mime || !info.isFile()) return finish(404)
      res.setHeader('Content-Type',mime)
      res.setHeader('Accept-Ranges','bytes')
      const size=info.size
      let start=0,end=size-1
      if(req.headers.range){
        const r=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
        if(r && !r[1]) start=Math.max(0,size-Number(r[2]))
        if(r && r[1]) {
          start=Number(r[1])
          if(r[2]) end=Math.min(end,Number(r[2]))
        }
        if(!r || start>end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)){
          res.setHeader('Content-Range','bytes */'+size)
          return finish(416)
        }
        res.statusCode=206
        res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
      }
      res.setHeader('Content-Length',end-start+1)
      if (req.method==='HEAD'|| !size) return res.end()
      await pipeline(createReadStream(file,{start,end}),res)
    } catch {
      if(!res.headersSent && !res.destroyed) finish(404)
      else res.destroy()
    }
  })
}
if(import.meta.main){
  const {existsSync}=await import('node:fs')
  if(existsSync(new URL('./unpack.mjs',import.meta.url))) await import('./unpack.mjs')
  const port=Number(process.env.PORT||8787)
  if (!Number.isInteger(port) || port<1 || port>65535) throw Error('Invalid PORT')
  createServer().listen(port,'127.0.0.1',()=>console.log('Genie Live   http://127.0.0.1:'+port+'/'))
}
