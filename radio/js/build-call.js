// Work from the actual exchange after runway rotation and weather selection.
// Keep the choice boundaries separate from the more permissive speech parser.
import {reciprocal} from "../data/runways.js?v=1daeae206a";
import {buildCallsign} from "./callsign.js?v=1daeae206a";

const directions=["north","northeast","east","southeast","south","southwest","west","northwest"];
const bearing=/\b(north(?:east|west)?|south(?:east|west)?|east|west)(?=bound|\b)/i;
const runway=/\b(runway )?(\d{1,2})([LR]| (?:left|right))?\b/i;
const legs=/\b(right|left) (downwind|base|crosswind|traffic|closed traffic)\b/i;
const matches=(a,b)=>a.toLowerCase()===b.toLowerCase();
const options=list=>list.filter((x,i)=>x && list.findIndex(v=>matches(x,v))===i);
const guidance={
  Station:"Match the station to the frequency. For a self-announcement, address the airport’s traffic.",
  Callsign:"Check the registration in the flight display. On initial contact, use the full callsign.",
  Position:"Report where you are relative to the field. Check both the mileage and direction.",
  Closing:"Finish the self-announcement with the airport name so listeners know which airport you mean.",
  Runway:"Check the runway in use and any left or right designation. The number is the direction of travel.",
  Pattern:"Match both the traffic direction and the leg you’re joining or flying.",
  Altitude:"Use the altitude for this report. Check whether the call asks for your current or assigned altitude.",
  Clearance:"Read back the specific authorization. A change in runway or clearance changes what you can do.",
  Handoff:"Match both the station and the frequency in the handoff.",
  ATIS:"Use the information letter from the weather broadcast.",
  Heading:"Check each of the three digits of the assigned heading.",
  Entry:"Check how you plan to enter the pattern and where you’ll cross the field."
};
const alternatives=[
  [/^cleared into/i,"Airspace","remaining outside Bravo airspace","cleared through Charlie airspace"],
  [/^ready to taxi/i,"Request","request progressive taxi","ready for departure"],
  [/^hold(?:ing)? short/i,"Movement","cross","line up and wait"],
  [/^holding position/i,"Movement","continuing taxi","crossing the runway"],
  [/^taxiing to the FBO/i,"Destination","taxiing to the terminal","taxiing to the fuel pumps"],
  [/^taxiing from/i,"Location","taxiing from the terminal to","taxiing from the fuel pumps to"],
  [/^(via |on |at )(Alfa|Alpha|Foxtrot|Mike|Bravo)$/i,"Taxiway","Alfa","Bravo","Foxtrot","Mike"],
  [/^Foxtrot$/i,"Taxiway","Mike","Charlie"],
  [/^(taxi |FBO )via/i,"Taxi route","via Alfa Mike","via Bravo Mike","via Bravo Foxtrot"],
  [/^request flight following/i,"Request","request traffic advisories to Squawk Field","request vectors to Squawk Regional"],
  [/^(fly )?runway heading$/i,"Flight path","turn left on departure","turn right on departure"],
  [/^extend(ing)? downwind$/i,"Sequence","turning base now","making a right 360"],
  [/^turn(ing)? (right )?base/i,"Sequence","extending downwind","turning left base now"],
  [/^staying with you/i,"Frequency","switching to ground","switching to departure"],
  [/^remaining in the pattern/i,"Intentions","departing the pattern","returning to parking"],
  [/^Tower will call base/i,"Sequence","turning base now","I’ll call base"],
  [/^teardrop$/i,"Entry","straight in","direct entry"],
  [/^(FBO ramp|at the FBO)/i,"Location","at the terminal","at the run-up area"],
  [/^at Bravo/i,"Intersection","at Bravo and Mike","at Alfa and Foxtrot"],
  [/^(taxiing |taking$|departing$|clear of$)/i,"Movement","holding short of","clear of","taxiing to"],
  [/^(cross$|line up and wait)/i,"Movement","hold short","cross","line up and wait"],
  [/^cleared (to land|for the option|touch)/i,"Clearance","cleared to land","cleared for the option","cleared touch and go"],
  [/^cleared for takeoff/i,"Clearance","line up and wait","hold short"],
  [/^remaining outside/i,"Airspace","remaining outside Bravo airspace","remaining outside Charlie airspace","cleared into Bravo airspace"],
  [/^(request taxi to|taxi to)/i,"Destination","taxi to the terminal","taxi to the fuel pumps"],
  [/^(request progressive|request taxi|ready for departure)/i,"Request","request taxi","request progressive taxi","ready for departure"],
  [/^(request the option|request full length|request Bravo)/i,"Request","request the option","request flight following","request full length"],
  [/^(crossing midfield|overflying midfield|inbound to overfly)/i,"Entry","entering on the 45","joining on a straight-in"],
  [/^(staying outside|extending to follow|extending downwind to follow)/i,"Spacing","turning base ahead of traffic","joining behind the traffic on final"],
  [/^you’ll call/i,"Sequence","turning base now","extending downwind","making a right 360"],
  [/^(final|going around|continuing)$/i,"Approach","final","going around","continuing"],
  [/^number two/i,"Sequence","number one","number three"],
  [/^report midfield/i,"Report","report base","report final"],
  [/^(inbound|straight out)/i,"Intentions","departing the pattern","remaining in the pattern","straight out"],
  [/^(resuming own navigation|proceed direct)/i,"Flight path","fly runway heading","resuming own navigation","proceed direct"],
  [/^frequency change approved/i,"Frequency","switching to ground","remaining on tower","frequency change approved"],
  [/^say again/i,"Response","wilco","holding position"],
  [/^giving way/i,"Traffic","giving way to the Skyhawk","following the fuel truck"],
  [/^unable$/i,"Response","affirmative","wilco"],
  [/^verify cleared/i,"Clarification","verify cleared for the option","verify cleared for takeoff"],
  [/^squawk VFR/i,"Transponder","squawk standby","squawk ident"],
];

export function buildChoices(step,cs,airport,abbrevAllowed=false) {
  const slots=[];
  const push=(label,answer,others,valid=[answer],join=", ")=>{
    const opts=options([answer,...others]);
    slots.push({label,opts,valid,join,tip:guidance[label]});
  };
  const field=airport.type==="nontowered";
  const decide=step.decide||step.evalSpec.keywords?.some(k=>k.intent&&!k.optional);
  function phrase(text,join=", ") {
    const add=(label,others,valid)=>push(label,text,others,valid,join);
    if(text===cs.fullSpoken||text===cs.abbrevSpoken){
      // Similar tails require listening for the whole identifier.
      const allowed=step.evalSpec.allowAbbrev??abbrevAllowed;
      const valid=allowed?[cs.fullSpoken,cs.abbrevSpoken]:[cs.fullSpoken];
      const other=[1,2,3].map(n=>buildCallsign("N"+cs.body.replace(/\d(?=\D*$)/,(d,i)=>String(i?(+d+n)%10:1+(+d+n-1)%9)),cs.type).fullSpoken);
      return add("Callsign",[...valid,...other,"Skyhawk Eight One Romeo","Archer Five Two Kilo"].filter(x=>x!==text).slice(0,3),valid);
    }
    if(/^(Squawk Field traffic|(?:Squawk|International|Municipal) (Tower|Ground|Approach|Departure))$/i.test(text)){
      return add("Station",field?["Squawk Regional traffic","Squawk Field tower"]:
        Object.entries(airport.freqs).filter(([key])=>key!=="atis").map(([,f])=>f.label));
    }
    if(text==="Squawk Field")return add("Closing",["Squawk Regional","Squawk Municipal"]);
    if(/^(with )?information /i.test(text))return add("ATIS",["Bravo","Delta","Kilo","Mike"].map(v=>text.replace(/\S+$/,v)).filter(v=>v!==text).slice(0,2));
    if(/^\d,\d{3}$|^(maintain|climbing to) \d,\d{3}$/i.test(text)){
      return add("Altitude",[-500,500].map(d=>text.replace(/\d,\d{3}/,v=>(+v.replace(",","")+d).toLocaleString("en-US"))));
    }
    if(bearing.test(text)){
      const index=directions.indexOf(text.match(bearing)[0].toLowerCase());
      const others=[-1,1].map(n=>text.replace(bearing,directions[(index+n+8)%8]));
      if(text.includes("miles"))others.push(text.replace(/^\S+/,m=>({eight:"ten",ten:"eight",twelve:"ten","10":"8"}[m]||"10")));
      return add(text.includes("miles")?"Position":"Direction",others);
    }
    if(step.evalSpec.trafficReport && /^(negative contact|traffic in sight|looking for)/i.test(text)){
      const reports=["traffic in sight","negative contact"];
      const valid=step.evalSpec.trafficReport==="unseen"?[text]:options([text,...reports]);
      return add("Traffic",[...reports,"traffic no factor"].filter(v=>!text.toLowerCase().startsWith(v)),valid);
    }
    if(/^passing 700$/i.test(text))return add("Altitude",["passing 1,700","passing 2,700"]);
    if(/^climbing VFR$/i.test(text))return add("Flight path",["level VFR","descending VFR"]);
    if(/^Taxi to the FBO via Bravo$/i.test(text))return add("Taxi route",["Taxi to the FBO via Alfa","Taxi to the FBO via Charlie"]);
    if(/^heading /i.test(text))return add("Heading",["zero niner zero","one eight zero","two seven zero","three six zero"].map(v=>"heading "+v));
    if(/^squawk \d/i.test(text))return add("Transponder",["squawk 4236","squawk 4623","squawk 4265"]);
    if(/\b(point|118\.|121\.|125\.)/i.test(text))return add("Handoff",/departure/i.test(text)?["Departure 125.7","Approach 124.6"]:/ground/i.test(text)?["Ground 121.9","Tower 118.1"]:["Tower 118.7","Ground 121.7"]);
    if(legs.test(text) && !/turning right base now/i.test(text)){
      const [,side,leg]=text.match(legs);
      return add("Pattern",[
        text.replace(legs,(side.toLowerCase()==="right"?"left":"right")+" "+leg),
        text.replace(legs,side+" "+(leg==="base"?"downwind":"base"))]);
    }
    if(/\b(?:full stop|touch and go|low approach|stop and go)$/i.test(text)){
      const choices=(field?["full stop","touch and go","stop and go","low approach"]:["full stop","touch and go"])
        .map(v=>text.replace(/full stop|touch and go|low approach|stop and go/i,v));
      return add("Intentions",choices,decide?choices:[text]);
    }
    if(/^runway \d|^Alpha to \d/i.test(text)){
      const [,prefix,n,suffix=""]=text.match(runway);
      const change=(num,side)=>text.replace(runway,(prefix||"")+num+side);
      const opposite={"L":"R","R":"L"," left":" right"," right":" left"}[suffix.length===1?suffix:suffix.toLowerCase()];
      return add("Runway",opposite?[change(n,opposite),change(reciprocal(+n),opposite),change(reciprocal(+n),suffix)]:[change(reciprocal(+n),"")]);
    }
    const rule=alternatives.find(([pattern])=>pattern.test(text));
    if(rule){
      let others=rule.slice(2);
      if(rule[1]==="Taxiway" && text.includes(" "))others=others.map(x=>text.split(" ")[0]+" "+x);
      if(rule[1]==="Taxi route")others=others.map(x=>text.split(" ")[0]+" "+x);
      return add(rule[1],others.filter(v=>!matches(text.replace(/alpha/i,"Alfa"),v)));
    }
    // Future lessons can supply their own alternatives without changing the grammar.
    const slot=step.builder?.find(s=>s.opts.includes(text));
    add(slot?.label||"Message",slot?.opts||[]);
  }
  const body=step.hint.replace(/\.$/,"");
  if(step.id==="readback-option"){
    const accept=body.slice(0,body.lastIndexOf(", "));
    const unable="Unable short approach, request normal pattern";
    push("Response",accept,[unable,"Make short approach, cleared to land"],[accept,unable]);
    phrase(body.slice(body.lastIndexOf(", ")+2));
  }else{
    for(const part of body.split(/,\s+(?!looking,)/i)){
      const segments=part.split(/\s+at (?=\d,\d{3})|\s+(?=with information |inbound full stop|runway \d)|(?<=\d|\dR|\dL|right|left)\s+(?=(?:via|on|at) (?:Alpha|Alfa|Foxtrot|Mike|Bravo)\b|cleared (?:to land|for the option|touch and go))|(?<=\d)\s+(?=for right downwind)/i);
      for(const [i,s] of segments.entries())phrase(s,!i?", ":/^\d,/.test(s)?" at ":" ");
    }
  }
  return slots;
}

export function assemble(slots,selections) {
  return slots.reduce((call,s,i)=>selections[i]?call+(call?s.join:"")+selections[i]:call,"");
}
