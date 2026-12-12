import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
try {
 const p=await b.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(6000);
 const errors=[];
 p.on("pageerror",e=>errors.push(e));
 await p.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,tail:"N575Y",inputMode:"ptt",light:true,runways:{field:21,tower:35}}));
   speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
   window.SpeechRecognition=window.webkitSpeechRecognition=class {
     start(){}
     stop(){
       const r=[{transcript:window.heard}];r.isFinal=true;
       this.onresult({results:[r],resultIndex:0});
       this.onend();
     }
   };
 });
 for(const [width,height] of [[390,844],[320,568],[844,390],[768,1024],[1366,768]]){
   await p.setViewportSize({width,height});
   await p.goto("http://127.0.0.1:8765/radio/?flight=sqf-dep");
   await p.click("#fs-listen-next");
   await p.evaluate(()=>window.heard="squawkfield traffic skyhawk 575 Yankee taxiing to Runway 21 squat field");
   await p.locator("#fs-ptt-btn").click({delay:100});
   await p.click(".fs-interpret summary");
   await p.waitForTimeout(250);
   const save=async key=>p.screenshot({path:"/tmp/"+key+width+".png"});
   await save("review");
   const visible=async sel=>assert.ok(await p.locator(sel).evaluate(el=>{
     const box=el.getBoundingClientRect(), flow=document.querySelector(".fs-flow").getBoundingClientRect();
     const actions=document.querySelector(".fs-action-bar").getBoundingClientRect();
     return box.bottom<=flow.bottom+1 && box.top>=flow.top-1 && flow.bottom<=actions.top+1 && actions.bottom<=innerHeight+1 && box.right<=innerWidth;
   }),width+" "+sel);
   await visible(".fs-interpret p");
   await p.click("#fs-continue-btn");
   await p.click(".fs-taxi-btn");
   await p.click("[data-inmode=builder]");
   const opts=["Squawk Field traffic","Skyhawk Five Seven Five Yankee","departing","Runway 21","westbound departure","Squawk Field"];
   for(const [i,answer] of opts.entries()){
     const choices=p.locator('[data-slot="'+i+'"]');
     const list=await choices.allTextContents();
     assert.ok(list.length>=2 && list.every(v=>v.trim()),list);
     assert.ok(await p.isDisabled("#fs-tx-b"));
     await choices.nth(list.indexOf(answer)).click();
   }
   await p.waitForTimeout(250);
   assert.equal(await p.textContent(".fs-builder-prev"),"Squawk Field traffic, Skyhawk Five Seven Five Yankee, departing Runway 21, westbound departure, Squawk Field");
   await p.click("#hear-built");
   await p.click('[data-revise="3"]');
   await p.click('[data-val="Runway 3"]');
   await p.click("#fs-tx-b");
   assert.match(await p.innerText(".fs-fb"),/Check runway/);
   const selections=await p.innerText(".fs-builder-prev");
   await p.click(".fs-retry-hint");
   assert.match(await p.innerText("#fs-call-help"),/runway two one/i);
   await p.click(".fs-retry-hint");
   assert.equal(await p.innerText(".fs-builder-prev"),selections);
   await p.click('[data-val="Runway 21"]');
   await p.waitForTimeout(250);
   await save("builder");
   await visible(".fs-builder-prev");
   await p.click("#fs-tx-b");
   await p.waitForSelector("#fs-continue-btn");
   console.log(width,"expanded feedback and builder passed");
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
