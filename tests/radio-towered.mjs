import assert from "node:assert/strict";
import {MISSION_CATALOG,generateRandomMission,secondLeg} from "../radio/data/missions.js";
import {runwayPlan} from "../radio/data/runways.js";
import {situations} from "../radio/data/situations.js";
import {buildEncounter} from "../radio/data/encounters.js";
import {buildCallsign} from "../radio/js/callsign.js";
import {AIRPORTS,randomWeather} from "../radio/data/airports.js";
import {evaluateTransmission} from "../radio/js/evaluator.js";
import {buildChoices,assemble} from "../radio/js/build-call.js";
const callsign=buildCallsign("N575Y");
const airport=AIRPORTS.KSQR,weather=randomWeather("KSQR");
const ctx={airport,callsign,weather};
const mission=id=>MISSION_CATALOG.find(m=>m.id===id).build(callsign,weather,"guided");
const grade=(s,text)=>evaluateTransmission(text,s.evalSpec,ctx);
const step=(run,id)=>run.steps.find(s=>s.id===id);
const flow=run=>run.steps.map(s=>s.freqKey).filter(Boolean).filter((key,i,a)=>a[i-1]!==key);
const departure=["atis","ground","tower","departure"];
const arrival=["atis","approach","tower","ground"];
for(const id of ["sqr-cold-dep","sqr-holdshort-hs1"]) {
 const run=mission(id);
 assert.deepEqual(flow(run),departure);
 assert.equal(step(run,"ack-departure").freqKey,"tower");
 const s=step(run,"copy-departure");
 for(const wrong of ["Departure 125.7 squawk 4263","Departure 125.2 squawk 4632","Tower 125.2 squawk 4263","Departure 125.2"])
   assert.ok(!grade(s,wrong+", Skyhawk 575Y").passed,wrong);
 assert.ok(grade(s,"Departure one two five point two squawk four two six three Skyhawk 575Y").passed);
 assert.ok(!grade(step(run,"check-in-departure"),"Squawk Tower Skyhawk 575Y ready for departure passing 700").passed);
}
for(const id of ["sqr-standby-trap","sqr-arrival","municipal-arrival","international-arrival"]){
 const run=mission(id);
 assert.deepEqual(flow(run),id==="municipal-arrival"?["atis","tower","ground"]:arrival);
 assert.equal(run.steps[run.steps.findIndex(s=>s.id==="call-ground-ramp")-1].freqKey,"tower");
 assert.equal(step(run,"call-ground-ramp").freqKey,"ground");
 const s=step(run,"ack-parking");
 assert.ok(!grade(s,s.hint.replace("Bravo","Alfa")).passed);
}
for(let i=0;i<60;i++){
 const run=generateRandomMission("towered").build(callsign,weather,"real");
 assert.deepEqual(flow(run),run.startNode==="ramp"?departure:arrival);
 assert.ok(!run.steps.some(s=>s.autoTuneNext));
}
for(const s of [step(mission("sqr-arrival"),"readback-extend"),step(mission("sqr-standby-trap"),"st-rb-entry")]){
 const slots=buildChoices(s,callsign,airport,true);
 for(const report of ["traffic in sight","negative contact"]){
   const slot=slots.find(slot=>slot.label==="Traffic");
   assert.ok(slot.valid.includes(report));
   const line=assemble(slots,slots.map(x=>x===slot?report:x.opts[0]));
   assert.ok(grade(s,line).passed,line);
 }
}
for(const id of ["radio-searching","radio-sighted"]){
 const m=situations.find(s=>s.id===id);
 for(const contact of ["searching","sighted"]){
   const run=buildEncounter(m,situations,callsign,weather,{contact});
   const s=run.steps[1];
   assert.equal(grade(s,s.hint).contact,contact);
   const follow=contact==="sighted";
   assert.equal(/follow that traffic/i.test(s.atcReply.text),follow);
   assert.equal(run.steps.some(s=>s.choices?.some(c=>c.label==="Keep extending")),!follow);
   for(const text of ["traffic no factor","negative contact traffic in sight","roger"])
     assert.ok(!grade(s,text+" Skyhawk 575Y").passed);
   assert.equal(grade(s,"traffic not in sight Skyhawk 575Y").contact,"searching");
 }
}
// The tower belongs to Squawk Regional. A position report and a
// departure request are separate parts of this first call.
const crossing=situations.find(m=>m.id==="radio-crossing");
const far=runwayPlan("KSQR",{tower:5}).scenario(buildEncounter(crossing,situations,callsign,weather,{}));
const first=far.steps.find(s=>s.evalSpec?.holdShort==="5L");
const heard="squawkfield Tower Skyhawk 575 Yankee holding short of Runway five left";
const towerCall=text=>evaluateTransmission(text,first.evalSpec,{...ctx,voice:true});
assert.deepEqual(towerCall(heard).missingCritical,["Squawk Tower","Ready for departure"]);
assert.match(towerCall(heard).polishTips.join(" "),/Squawk Field is non-towered.*Squawk Regional.*Squawk Tower/);
const corrected=heard.replace("squawkfield","Squawk");
assert.deepEqual(towerCall(corrected).missingCritical,["Ready for departure"]);
assert.ok(towerCall(corrected+" at Mike ready for departure").perfect);
assert.ok(!towerCall(heard+" at Mike ready for departure").passed);
assert.ok(!towerCall(corrected.replace("Tower","Ground")+" ready for departure").passed);

const leg=secondLeg.build(callsign,weather,"guided");
assert.equal(leg.initialTraffic.length,0);
assert.equal(leg.steps.find(s=>s.stageTraffic).id,"inbound-leg");
assert.ok(!grade(step(leg,"traffic"),"traffic in sight Skyhawk 575Y").passed);
console.log("Towered flows, handoffs, traffic reports and clearances passed");
