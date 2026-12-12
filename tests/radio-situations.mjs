import assert from "node:assert/strict";
import {situations,drawSituation} from "../radio/data/situations.js";
import {createAirport,randomWeather} from "../radio/data/airports.js";
import {buildCallsign,speakRunway} from "../radio/js/callsign.js";
import {spokenExample} from "../radio/js/phraseology.js";
import {phrases} from "../radio/data/phrases.js";
import {voiceParts} from "../radio/js/voice-pack.js";
import {evaluateTransmission,normalizeAviationText} from "../radio/js/evaluator.js";
import {runwayPlan} from "../radio/data/runways.js";
import {existsSync} from "node:fs";
const store={};
assert.equal(new Set(situations.map(()=>drawSituation(store).id)).size,situations.length);
assert.notEqual(store.situationHistory.at(-1),drawSituation(store).id);
for (const voice of Object.values(phrases)) {
  for(let i=1;i<=36;i++)assert.ok(voice["runway "+speakRunway(i)]);
  for(const id of Object.values(voice))assert.ok(existsSync(new URL("../radio/audio/"+id+".mp3",import.meta.url)),id);
}
const fails=new Map();
let count=0,voiceCount=0;
for(let n=1;n<=36;n++) for(const tail of ["N831FW","N172SP","N72JD"])for(const m of situations){
  const callsign=buildCallsign(tail);
  const selection={field:n,tower:n};
  const airport=createAirport(m.airportId,selection),weather=randomWeather(m.airportId,airport);
  const run=runwayPlan(m.airportId,selection).scenario(m.build(callsign,weather));
  assert.ok(airport.nodes[run.startNode]);
  for(const a of run.initialTraffic)assert.ok(airport.nodes[a.nodeId]);
  for(const s of run.steps){
    assert.equal(airport.freqs[s.freqKey].freq,run.startFreq);
    for(const msg of [s.atcReply,s.broadcast,s.hint && {text:s.hint,role:"pilot"}].filter(Boolean)){
      const text=spokenExample(msg.text);
      if(!voiceParts(text,msg.role))fails.set(s.id+" "+msg.role,text);
    }
    if(!s.evalSpec) continue;
    const ctx={airport,callsign,weather};
    for(const input of [s.hint,spokenExample(s.hint),s.builder.map(b=>b.opts[0]).join(", ")]){
      const result=evaluateTransmission(input,s.evalSpec,ctx);
      count++;
      if(!result.perfect)fails.set("grade "+s.id,[input,result.summary,normalizeAviationText(input).digitText]);
    }
    // Simulate common dictation errors throughout each exchange, including
    // callsigns and traffic sequence, without sending the grader an answer.
    const heard=spokenExample(s.hint).replace(/\bsquawk field\b/gi,"Scofield")
      .replace(/\btwo\b/gi,"to").replace(/\bfour\b/gi,"for")
      .replace(/\bright\b/gi,"write").replace(/\bdownwind\b/gi,"down when");
    for(const input of [heard,heard.replace(/[,.]/g,"")]){
      // With no pause, "one for departure" needs independent evidence for 14.
      const alternatives=/runway (one|to|three) for departure/i.test(input)
        ? [input.replace(/ for departure/i," four departure")] : [];
      const result=evaluateTransmission(input,s.evalSpec,{...ctx,voice:true,alternatives});
      voiceCount++;
      if(!result.perfect)fails.set("voice "+s.id,[input,result.summary,result.polishTips]);
    }
    const bad=s.builder.map(b=>b.opts.at(-1) && b.label!=="Aircraft"?b.opts.at(-1):b.opts[0]).join(", ");
    if(evaluateTransmission(bad,s.evalSpec,ctx).passed)fails.set("bad "+s.id,bad);
  }
}
for(const [k,v] of fails)console.log(k,v);
assert.equal(fails.size,0);
console.log(situations.length,"situations,",count,"example checks and",voiceCount,"simulated transcripts across 36 runway settings passed");
