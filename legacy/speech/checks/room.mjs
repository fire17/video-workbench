import chromium from '@sparticuz/chromium'
import {chromium as pw} from 'playwright-core'
import {pathToFileURL} from 'url'
import assert from 'node:assert/strict'
let browser=await pw.launch({args:[...chromium.args,'--disable-background-networking','--disable-gpu','--disable-software-rasterizer'],executablePath:await chromium.executablePath(),headless:true});
let p=await browser.newPage({viewport:{width:390,height:844},offline:true}),errors=[]
p.on('pageerror',e=>errors.push(e.message))
try{
await p.goto(pathToFileURL(process.argv[2]).href)
let click=s=>p.locator(s).first().click({timeout:3000}), wait=async()=>p.waitForFunction(()=>audio.readyState>=2&&!audio.paused&&audio.currentTime>.01,null,{timeout:5000})
let tab=m=>click('nav button[data-mode='+m+']')
for(let w of [390,1280,320]){
 await p.setViewportSize({width:w,height:w===1280?960:844})
 await p.screenshot({path:'he'+w+'.png'})
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),w)
}
await p.setViewportSize({width:390,height:844})
await click('#pair');await wait();
assert.equal(await p.locator('#save').getAttribute('download'),'window-noa-m.mp3')
await p.waitForFunction(()=>take.file==='window-noa-f.mp3'&&!audio.paused&&audio.currentTime>0,null,{timeout:6000})
await p.screenshot({path:'he-f.png'})
await click('#voices button:last-child'); await wait()
assert.equal(await p.locator('#save').getAttribute('download'),'window-ariel-f.mp3')
await click('#repeat');assert.equal(await p.evaluate(()=>audio.loop),true);await click('#repeat')
let dl=p.waitForEvent('download',{timeout:4000}); await click('#save');let d=await dl;assert.equal(d.suggestedFilename(),'window-ariel-f.mp3');await d.saveAs('he-export.mp3')
await click('#next');await wait();assert.equal(await p.evaluate(()=>take.title),'שלך')
for (let m of ['context','style','voices','reels']){
 await tab(m);await click('#play');await wait();
 if(m==='reels'){
  await p.evaluate(()=>{audio.currentTime=8.2});await p.waitForFunction(()=>$('status').textContent==='אדם',null,{timeout:2500})
  await p.screenshot({path:'he-scene.png'})
  assert.ok(await p.evaluate(()=>$('sentence').textContent.includes('מאיזה')))
 }
 await click('#play');console.log(m,await p.evaluate(()=>[take.file,$('issue').textContent]))
}
let report=await p.evaluate(async()=>{
 let visited=[]
 for(const m of ['pairs','context','voices','style','reels']){
   change(m)
   for(const t of titles){
    choose(t,false)
    const vs=document.querySelectorAll('[data-voice]')
    for(const v of vs.length?[...vs]:[null]){
      if(m!=='voices'&&v)v.click()
      for(const c of options){
        if(visited.includes(c.file))continue
        load(c,false)
        await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(new Error(c.file+' timeout')),2000);audio.addEventListener('loadeddata',()=>{clearTimeout(t);resolve()},{once:true})})
        if(Math.abs(audio.duration-c.seconds)>.08||!isFinite(audio.duration)||$('save').download!==c.file||$('issue').textContent||document.body.scrollWidth>innerWidth)throw Error(JSON.stringify([c.file,audio.duration,c.seconds,$('save').download,$('issue').textContent,document.body.scrollWidth,innerWidth]))
        visited.push(c.file)
      }
    }
   }
 }
 return {total:clips.length,visited:visited.length}
})
console.log(report);assert.equal(report.visited,81);assert.equal(report.total,81);assert.deepEqual(errors,[])
}finally{console.log(errors);await browser.close()}
