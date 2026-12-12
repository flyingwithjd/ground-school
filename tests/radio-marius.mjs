import assert from "node:assert/strict";
import {statSync} from "node:fs";
import {marius} from "../radio/data/marius.js";
import {speakRunway} from "../radio/js/callsign.js";
import {voiceParts} from "../radio/js/voice-pack.js";

const clips=new Set(Object.values(marius));
for(const id of clips){
  assert.match(id,/^m[0-9a-f]{12}$/);
  assert.ok(statSync(new URL("../radio/audio/"+id+".mp3",import.meta.url)).size>500,id);
}
function controller(text,role){
  const ids=voiceParts(text,role);
  assert.ok(ids?.length && ids.every(id=>clips.has(id)),text);
  return ids;
}
for(let runway=1;runway<=36;runway++){
  for(const side of ["","L","R"]){
    const phrase="runway "+speakRunway(runway+side);
    assert.deepEqual(controller(phrase,"tower"),[marius[phrase]]);
  }
  const phrase="runway "+speakRunway(runway+"R")+", cleared to land";
  assert.equal(controller(phrase,"tower").length,1);
}
controller("Skyhawk five seven five Yankee, hold position, give way to the fuel truck","ground");
controller("Contact Squawk Tower one one eight point one","approach");
controller("Radar service terminated, squawk VFR, frequency change approved","departure");
const pilot=voiceParts("Traffic in sight, Skyhawk Five Seven Five Yankee.","pilot");
assert.ok(pilot?.length && pilot.every(id=>!clips.has(id)));
console.log(clips.size,"Marius files and all runway combinations verified");
