import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
try {
 const p=await b.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on("pageerror",e=>{errors.push(e);console.error(e)});
 await p.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,tail:"N831FW",inputMode:"type",light:true}));
   speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
 });
 for (const [flight,branch] of [["sqr-cold-dep"],["sqr-holdshort-hs1"],["sqr-standby-trap"],["municipal-arrival"],["international-arrival"],["sqr-pattern-slang","unable"],["sqf-pattern-first","low approach"],["sqf-pattern-first","stop and go"],["field-to-regional"],["sqr-arrival","clarify"]]) {
   await p.goto("http://127.0.0.1:8765/radio/?flight="+flight);
   await p.waitForSelector("#fs-dock");
   const seen=[];
   for(let n=0;n<60;n++) {
     if(await p.locator(".rd-debrief").count()) break;
     const st=await p.evaluate(()=>window.__rd.step);
     seen.push(st.id);
     if(st.freqKey) await p.locator('[data-fkey="'+st.freqKey+'"]').click();
     if(st.kind==="taxi") {
       await p.locator(".fs-taxi-btn").filter({hasText:st.choices.find(c=>c.correct).label}).first().click();
     } else if(st.kind==="listen") {
       await p.locator("#fs-listen-next").click();
     } else {
       let text=st.hint;
       if(branch==="unable" && st.id==="readback-option") text="Unable short approach Skyhawk 831FW";
       if(st.id==="pf-final" && branch) text=text.replace("full stop",branch);
       const say=async t=>{await p.fill("#fs-type-in",t);await p.locator("#fs-type-form button").click()};
       if(branch==="clarify" && st.id==="inbound-approach") {
         await say(text.replace(" at 5,500",""));
         assert.ok(await p.evaluate(()=>window.__rd.state.partial));
         text="5500 Skyhawk 831FW";
       }
       await say(text);
       if(await p.locator("#fs-continue-btn").count()) await p.locator("#fs-continue-btn").click();
     }
     try {await p.waitForFunction(id=>document.querySelector(".rd-debrief") || window.__rd.step?.id!==id,st.id)}
     catch(e){console.error(flight,st.id,await p.innerText("#fs-dock"));throw e}
     if (flight==="municipal-arrival" && st.id==="initial") {
       assert.equal(await p.evaluate(()=>window.__rd.state.radioLog.filter(x=>x.text==="Aircraft calling Municipal Tower, standby.").length),1);
     }
   }
   assert.ok(await p.locator(".rd-debrief").count());
   if(branch==="unable") assert.ok(seen.includes("normal-base")&&!seen.includes("fly-short-app"));
   if(branch==="stop and go") assert.ok(seen.includes("pf-stopped"));
   if(branch==="low approach") assert.ok(seen.includes("pf-l1-final"));
   if(flight==="field-to-regional") assert.ok(seen.includes("following")&&seen.includes("taxi-to-fbo"));
   assert.equal(errors.length,0);
   console.log(flight,branch || "",seen.length,"steps passed");
 }
} finally {await b.close()}
