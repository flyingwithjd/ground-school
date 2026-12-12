import assert from "node:assert/strict";
import {drawSituation,situations} from "../radio/data/situations.js";
import {buildCallsign} from "../radio/js/callsign.js";
import {runwayPlan} from "../radio/data/runways.js";
import {createAirport,randomWeather} from "../radio/data/airports.js";
import {spokenExample} from "../radio/js/phraseology.js";
import {evaluateTransmission} from "../radio/js/evaluator.js";
import {voiceParts} from "../radio/js/voice-pack.js";

const failures=new Map(),lengths=[],variants=new Set();
let voiceChecks=0;
const random=Math.random;
let seed=15;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
try{
for(let n=1;n<=36;n++){
 const store={};
 for(let i=0;i<situations.length;i++){
  const m=drawSituation(store), sel={field:n,tower:n};
  const airport=createAirport(m.airportId,sel);
  const callsign=buildCallsign("N575Y"),weather=randomWeather(m.airportId,airport);
  const run=runwayPlan(m.airportId,sel).scenario(m.build(callsign,weather));
  const ids=run.steps.map(s=>s.id);
  assert.equal(new Set(ids).size,ids.length,m.id+" "+ids);
  variants.add(ids.join(","));
  const count=run.steps.filter(s=>s.evalSpec).length;
  lengths.push(count);
  assert.ok(count>=3,m.id);
  assert.ok(airport.nodes[run.startNode]);
  let actors=run.initialTraffic, position=run.startNode;
  for(const s of run.steps){
    if(s.id==="continue-0" || s.id==="continue-1")assert.equal(position,"final_2mi");
    if(s.id==="continue-2")assert.equal(position,"final_28r");
    if(s.id==="around-0")assert.equal(position,"short_fin");
    if(s.id==="continue-1")assert.deepEqual(s.replyPath,["final_28r"]);
    position=s.replyPath?.at(-1) || s.choices?.find(c=>c.correct)?.path?.at(-1) || position;
    if(s.stageTraffic)actors=s.stageTraffic;
    for(const a of actors)assert.ok(airport.nodes[a.nodeId]);
    for(const ch of s.choices||[]) if(ch.correct){
      for(const node of ch.path)assert.ok(airport.nodes[node],node);
      for(const move of ch.trafficMoves||[]){
        assert.ok(actors.some(a=>a.id===move.id));
        for(const node of move.path)assert.ok(airport.nodes[node],node);
      }
    }
    if(s.broadcast?.trafficId){
      const actor=actors.find(a=>a.id===s.broadcast.trafficId);
      assert.equal(s.broadcast.role,actor.role);
      assert.equal(s.broadcast.speaker,actor.label);
    }
    if(s.freqKey)assert.ok(airport.freqs[s.freqKey],m.id);
    for(const msg of [s.atcReply,s.broadcast,s.hint && {text:s.hint,role:"pilot"}].filter(Boolean)){
      const text=spokenExample(msg.text);
      if(!voiceParts(text,msg.role))failures.set(s.id+" "+msg.role,text);
    }
    if(!s.evalSpec)continue;
    if(/\b(?:downwind|crosswind|upwind)\b/i.test(s.hint)){
      for(const ending of ["one","won","1","wynn"]){
        const heard=spokenExample(s.hint).replace(/\b(down|cross|up)wind\b/gi,"$1 "+ending)
          .replace(/\bright\b/gi,"write").replace(/\bsquawk field\b/gi,"Scofield");
        const result=evaluateTransmission(heard,s.evalSpec,{airport,callsign,weather,voice:true});
        if(!result.perfect)failures.set("voice "+s.id,[heard,result.summary]);
        voiceChecks++;
      }
    }
    if(s.id==="occupied-1"){
      const ctx={airport,callsign,weather,voice:true};
      assert.ok(evaluateTransmission("going around Skyhawk 575 Yankee",s.evalSpec,ctx).passed);
      assert.equal(evaluateTransmission(s.hint,s.evalSpec,ctx).score,100);
      assert.ok(!evaluateTransmission("going around runway "+(n%36+1)+" Skyhawk 575 Yankee",s.evalSpec,ctx).passed);
    }
    for(const input of [s.hint,spokenExample(s.hint),s.builder.map(slot=>slot.opts[0]).join(", ")]){
      const r=evaluateTransmission(input,s.evalSpec,{airport,callsign,weather});
      if(!r.perfect)failures.set("grade "+s.id,[input,r.summary]);
    }
  }
 }
}
} finally {Math.random=random}
for(const x of failures)console.log(...x);
console.log(voiceChecks,"pattern transcripts",lengths.length,"flights",variants.size,"sequences",Math.min(...lengths),"-",Math.max(...lengths),"student calls");
assert.equal(failures.size,0);
