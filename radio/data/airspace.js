import {towerAtis,afterLanding} from "./regional.js?v=7372c953a7";
// Additional airspace exercises on the shared parallel-runway training layout.
const keyword=(label,...any)=>({label,any,critical:true});
const runway={runway:"28R",runwayCritical:true};
const heard=(role,text)=>({role,speaker:role==="approach"?"Approach · 124.6":"Tower · 118.1",text});
function response(id,freqKey,prompt,phrase,cs,spec,atcReply,initial=false) {
  const who=cs.fullSpoken;
  const parts=phrase.split("|");
  const hint=parts.length===2?parts.join(", "+who+", "):phrase+", "+who;
  const slots=[{label:"Message",opts:[parts.at(-1),"Standby"]},{label:"Identification",opts:[who]}];
  if(parts.length===2) {
    slots.reverse();
    slots.unshift({label:"Facility",opts:[parts[0],"Ground"]});
  }
  return {id,freqKey,prompt,hint,kind:initial?"transmit":"readback",evalSpec:{callsign:true,allowAbbrev:false,...spec},builder:slots,atcReply,ref:"AIM 3-2 · AIM 4-2"};
}
function maneuver(id,prompt,label,path,arrivalAtc,wrong,lesson) {
  return {id,prompt,kind:"taxi",arrivalAtc,routeHint:path,choices:[{label,correct:true,path},...(wrong?[{label:wrong,correct:false,lesson,incursion:true}]:[])]};
}
function arrival(cs,bravo,w,realism) {
  const name=bravo?"International":"Municipal";
  const tower=name+" Tower";
  const first=bravo?"International Approach":tower;
  const role=bravo?"approach":"tower";
  const full=cs.fullSpoken;
  const short=cs.fullSpoken;
  const steps=[
    towerAtis(w,"Squawk "+name),
    response("initial",role,"You are 12 miles east at 5,500 feet. Call "+first+" for a full-stop arrival with the ATIS letter.",first+"|12 miles east at 5,500 with information "+w.atisWord+", inbound full stop",cs,
      {facility:[first.toLowerCase()],atis:true,facilityCritical:true,altitude:5500,keywords:[keyword("Position","12 miles east","12 east"),keyword("Arrival","inbound","full stop","to land")]},
      heard(role,bravo?full+", International Approach, radar contact, standby.":"Aircraft calling Municipal Tower, standby."),true),
    maneuver("boundary","You are still outside the airspace. What does the last message allow?","Remain outside",["outside"],
      heard(role,bravo?full+", cleared into the Bravo, maintain five thousand five hundred.":full+", Municipal Tower, enter right downwind runway two eight right, report midfield."),
      "Enter now",bravo?"Radar contact alone does not clear you into Class B. Wait for an explicit clearance.":"Tower did not identify your aircraft. Stay outside Class D until two-way communication is established."),
  ];
  if(bravo) steps.push(
    response("bravo","approach","Read back the airspace clearance and altitude.","Cleared into the Bravo, maintain 5,500",cs,
      {altitude:5500,keywords:[keyword("Bravo clearance","cleared into the bravo","cleared into bravo","cleared through the bravo","cleared into class bravo")]},
      heard("approach",short+", descend at pilot’s discretion, contact International Tower one one eight point one.")),
    response("handoff","approach","Read back the Tower frequency.","Tower 118.1",cs,{freq:"118.1",freqCritical:true}),
    response("tower","tower","Change to Tower. Report your position, altitude and intentions.",tower+"|12 miles east at 5,500 inbound full stop",cs,
      {facility:["international tower"],facilityCritical:true,altitude:5500,keywords:[keyword("Inbound","inbound","full stop")]},
      heard("tower",full+", enter right downwind runway two eight right, report midfield."),true)
  );
  steps.push(
    response("entry","tower","Acknowledge the pattern entry and reporting point.","Right downwind runway 28 right, report midfield",cs,
      {...runway,keywords:[keyword("Right downwind","right downwind"),keyword("Reporting point","midfield")]}),
    maneuver("pattern","Join the assigned pattern at 1,000 feet.","Join right downwind",["dw_entry","dw_mid"]),
    response("report","tower","Make your midfield report.",tower+"|midfield right downwind runway 28 right",cs,
      {...runway,keywords:[keyword("Midfield","midfield"),keyword("Right downwind","right downwind")]},
      heard("tower",short+", runway two eight right, continue. Traffic departing."),true),
    maneuver("verify","You’re on downwind. Has Tower cleared you to land?","Continue the approach and verify",["dw_ext","base_28r"],null,"Treat continue as cleared to land","Continue is not a landing clearance. Ask Tower and be prepared to go around."),
    response("check","tower","On base, ask Tower to verify your landing clearance.",tower+"|verify cleared to land runway 28 right",cs,
      {...runway,keywords:[keyword("Clarification","verify","confirm","check landing clearance","request landing clearance")]},
      heard("tower",short+", runway two eight right, cleared to land."),true),
    response("land","tower","Read back the landing clearance.","Runway 28 right cleared to land",cs,{...runway,keywords:[keyword("Landing clearance","cleared to land")]}),
    maneuver("exit","After landing, clear the runway completely.","Land and exit on Foxtrot",["final_28r","short_fin","rwy_28r_td","rwy_28r_md","rwy_28r_ex","clear_f"])
  );
  return {startNode:"outside",startFreq:"127.4",initialTraffic:[],steps:afterLanding(steps,cs,name,realism)};
}
export const airspaceMissions=[false,true].map(bravo=>({
  id:bravo?"international-arrival":"municipal-arrival",airportId:bravo?"KSQI":"KSQM",kind:"towered",
  badge:bravo?"Class B":"Class D",level:bravo?"Class B":"Class D",order:bravo?11:5.5,
  title:bravo?"International · Beyond radar contact":"Municipal · Your first Tower arrival",
  short:bravo?"Secure a Bravo clearance, read back the altitude and change to Tower before joining the pattern.":"Call Tower directly, decide whether to enter Class D and verify the landing clearance.",
  duration:"5 min",skills:["Airspace entry","Tower","Landing clearance"],build:(cs,w,realism)=>arrival(cs,bravo,w,realism)
}));

export function normalPattern(cs,realism) {
  const extended=maneuver("normal-base","Stay on downwind until Tower calls your base.","Extend downwind",["dw_ext"],
    heard("tower",cs.abbrevSpoken+", turn right base, runway two eight right cleared to land."),"Turn short base","Tower instructed you to extend. If you cannot, advise Tower.");
  extended.choices[0].trafficMoves=[{id:"c172-94k",path:["rwy_28r_md","rwy_28r_ex","clear_f"],durationMs:3400}];
  return afterLanding([
    response("normal-readback","tower","Acknowledge the revised sequencing.","Extend downwind, Tower will call base",cs,{keywords:[keyword("Extend downwind","extend downwind","extending downwind")]}),
    extended,
    response("normal-landing","tower","Acknowledge the base turn and clearance.","Right base runway 28 right cleared to land",cs,{...runway,keywords:[keyword("Base","right base"),keyword("Landing clearance","cleared to land")]}),
    maneuver("normal-exit","Fly a normal base and final. Clear the runway on Foxtrot.","Land and clear",["base_28r","final_28r","short_fin","rwy_28r_td","rwy_28r_md","rwy_28r_ex","clear_f"])
  ],cs,"Squawk",realism);
}

export function enroute(cs) {
  const id=cs.fullSpoken;
  return [
    response("following","approach","Time jump · 25 miles east of Squawk Regional at 5,500. Ask Approach for VFR flight following to Regional.","Squawk Approach|25 miles east of Squawk Regional at 5,500, request flight following to Squawk Regional",cs,
      {facility:["squawk approach"],facilityCritical:true,altitude:5500,keywords:[keyword("Position","25 miles east","25 east"),keyword("Request","flight following","traffic advisories")]},
      heard("approach",id+", squawk four two six three."),true),
    response("transponder","approach","Read back the assigned transponder code.","Squawk 4263",cs,{keywords:[keyword("Assigned code","squawk 4263")]},
      heard("approach",id+", radar contact. Traffic eleven o’clock, two miles, opposite direction, altitude unknown.")),
    response("traffic","approach","You have looked for traffic but cannot locate it. Tell Approach.","Negative contact, looking",cs,
      {trafficReport:"unseen"},
      heard("approach",id+", traffic no factor. Radar service terminated, squawk V F R, frequency change approved.")),
    response("release","approach","Acknowledge the transponder change before monitoring ATIS.","Squawk VFR, frequency change approved",cs,
      {keywords:[keyword("VFR code","squawk vfr","squawk v f r","squawk 1200")]})
  ];
}
