import {decodeRadioIntents} from "./radio-intent.js?v=1daeae206a";

// Shared speech vocabulary. Choose by airport environment, never by the answer
// key. Each row is a spoken phrase followed by its common dictation variants.
export const WORD_TO_DIGIT = {
  zero: "0", oh: "0", o: "0",
  one: "1", wun: "1", won: "1",
  two: "2", to: "2", too: "2",
  three: "3", tree: "3",
  four: "4", fower: "4", for: "4",
  five: "5", fife: "5",
  six: "6",
  seven: "7",
  eight: "8", ait: "8", ate: "8",
  nine: "9", niner: "9",
};

export const COMPOUND_NUMS = {
  ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14",
  fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19",
  twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60",
  seventy: "70", eighty: "80", ninety: "90",
};

const common=[
  ["Skyhawk","sky hawk"],["Foxtrot","fox trot"],["runway","run way","runaway"],
  ["downwind","down wind","down win","down when","down went","town wind","down wend"],
  ["crosswind","cross wind","cross win","cross when"],["midfield","mid field","mid filled"],
  ["upwind","up wind","up win"],["full stop","full stock","fall stop"],
  ["touch and go","touching go","touch n go","touch and goal","touch in go"],
  ["stop and go","stop n go"],["go around","go a round","go round"],
  ["going around","going a round"],["straight in"],["inbound","in bound"],
  ["right downwind","write downwind","wright downwind"],
  ["left crosswind"],["right crosswind"],["left downwind for runway"],["right downwind for runway"],
  ["left downwind","lift downwind"],["right base","right bass","write base","write bass"],
  ["left base","left bass","lift base"],["turning final","turning vinyl","turning finale"],
  ["clear of runway","clear of run way"],["taxiway","taxi way"],["say again"],
  ["student pilot"],["traffic pattern"],["nautical miles"]
];
const field=[
  ["Squawk Field traffic"],
  ["Squawk Field"],["remaining in the pattern"],["departing the pattern"]
];
const tower=[
  ["cleared to land","clear DeLand","cleared DeLand","clear da land","cleared da land",
    "clear the land","cleared the land","clear to land","clear two land","cleared two land",
    "clear 2 land","cleared 2 land","clear too land","cleared too land","clear to lend",
    "cleared to lend","clear to lamb","cleared to lamb","claire to land","claire deland","clear tuh land"],
  ["cleared for takeoff","clear for takeoff","cleared four takeoff","clear four takeoff",
    "clear 4 takeoff","cleared 4 takeoff","clear for take of","cleared for take of"],
  ["cleared for the option","clear for the option","clear for the auction","cleared for the auction"],
  ["cleared touch and go","clear touch and go","cleared touching go"],
  ["line up and wait","line up in weight","lineup and weight","line up in wait","line up and way","line up n wait"],
  ["hold short","whole short","hold shirt","hold shore"],["holding short","holding shirt","holding shore"],
  ["hold position","whole position"],["holding position"],["taxi via","taxi vi uh","taxi by a"],
  ["ready for departure","ready four departure","ready 4 departure"],
  ["flight following","flight falling","flight follow wing"],["radar contact","radar contract"],
  ["traffic in sight","traffic in site","traffic in cite","traffic insight"],
  ["negative contact","negative contract"],["report midfield","report mid field"],
  ["extend downwind","extend down when","extend down win"],["right closed traffic","right close traffic"],
  ["runway heading","run way heading"],["request progressive taxi"],["remain outside"],
  ["Squawk Tower","squat tower","squad tower","squawked tower"],
  ["Squawk Ground","squat ground","squad ground"],["Squawk Approach","squat approach","squad approach"],
  ["Squawk Departure","squat departure","squad departure"],["contact ground"],["contact tower"],
  ["contact departure"],["frequency change approved"],["squawk VFR"]
];

const compact=s=>s.toLowerCase().replace(/[\s-]/g,"");
// Approximate sounds from the browser's text. Keep consonant order and
// distinguish short words. Never apply these folds to digits or callsigns.
function soundKey(s) {
  return compact(s).replace(/qu/g,"kw").replace(/ph/g,"f").replace(/ck|c(?=[aou])/g,"k")
    .replace(/aw|au|al(?=k)/g,"o").replace(/ee|ie(?=l)/g,"i").replace(/([flkts])\1+/g,"$1");
}

// Dictation frequently invents spellings for the fictional station name.
// Fold hard C/Q/K sounds within that syllable only, before joining "field".
// The clipped pronunciation needs the second syllable as corroboration.
function squawkSound(name,withField) {
  const key=soundKey(name.toLowerCase().replace(/(?:que|[cq]+)$/,"k"))
    .replace(/^sch/,"sk").replace(/^(s?)[cq]w/,"$1kw")
    .replace(/^sq/,"skw").replace(/([ao])\1+/g,"$1").replace(/o[aw](?=[ktd]|$)/,"o");
  if(/^skw[ao][ktd]$/.test(key))return true;
  return withField && /^(?:skw?[ao][ktd]?|kw[ao][ktd]|rok)$/.test(key);
}

export function matchFieldName(text) {
  const repair=(original,name,field)=>{
    const end=soundKey(field).replace(/led$/,"ld");
    if(!squawkSound(name,true) || !/^f[ie]ld?s?$/.test(end))return original;
    return "Squawk Field";
  };
  return text.replace(/^\s*([a-z]{3,10})[\s‑–-]*((?:f|ph)[a-z]{3,6})\b(?=[\s,.:;-]+traffic\b)/i,repair)
    .replace(/\b([a-z]{3,10})[\s‑–-]*((?:f|ph)[a-z]{3,6})\b(?=(?:[\s,.-]+traffic)?[\s,.!?]*$)/i,repair);
}

function index(rows) {
  const exact=new Map(),fuzzy=[];
  for(const row of rows) {
    const phrase=row[0], key=compact(phrase);
    for(const variant of row)exact.set(compact(variant),phrase);
    // Never guess a directional word, a number or a standalone clearance.
    if(key.length>=10 && phrase.includes(" ") && !/\b(left|right|go|short|heading|negative|ground|tower|approach|departure|squawk|sight)\b/i.test(phrase)){
      fuzzy.push({key,phrase,sound:soundKey(key)});
    }
  }
  return {exact,fuzzy,hints:rows.map(row=>row[0])};
}
const controlled=index([...common,...tower]),uncontrolled=index([...common,...field]);
const vocabulary=airport=>airport?.type==="nontowered"?uncontrolled:controlled;

export function speechHints(airport,callsign) {
  return [...new Set([...vocabulary(airport).hints,...Object.values(airport?.freqs||{}).map(f=>f.label),
    // Bias toward whole intentions without suggesting any runway number.
    "for departure","to follow","for the option","for a full stop","for a touch and go",
    "for right closed traffic","for left closed traffic",callsign?.fullSpoken,callsign?.abbrevSpoken].filter(Boolean))];
}

// Bounded edit distance. A second edit needs supporting evidence from a
// different recognition hypothesis, never just the phrase the lesson wants.
function near(a,b,budget){
  if(Math.abs(a.length-b.length)>budget)return false;
  let i=0;
  while(i<a.length && a[i]===b[i])i++;
  if(i===a.length || i===b.length)return true;
  if(!budget)return false;
  return near(a.slice(i+1),b.slice(i+1),budget-1) ||
    near(a.slice(i),b.slice(i+1),budget-1) || near(a.slice(i+1),b.slice(i),budget-1);
}
// Build the language of valid runway designators independently of the
// assigned runway. Dictation can mix digits, spoken numbers and homophones,
// and can fuse them into a single word. Never use edit distance for values.
function runwayNumbers(){
  const digit=Array.from({length:10},(_,i)=>[String(i)]);
  for(const [word,value] of Object.entries(WORD_TO_DIGIT))digit[value].push(word);
  const forms=new Map();
  for(let n=1;n<=36;n++) {
    const tens=Math.floor(n/10),ones=n%10;
    for(const last of digit[ones]){
      if(!tens)forms.set(last,n);
      for(const first of digit[tens]){
        // Preserve word boundaries where a homophone can also be split
        // into two digits ("too" is 2, "to o" is 20).
        forms.set(first+" "+last,n);
        if(!forms.has(first+last))forms.set(first+last,n);
      }
      if(tens===2 || tens===3)forms.set((tens===2?"twenty":"thirty")+last,n);
    }
  }
  for(const [word,value] of Object.entries(COMPOUND_NUMS))if(+value<=36)forms.set(word,+value);
  return forms;
}
const numbers=runwayNumbers();
const suffixes=[
  ["center",/center$|centre$|senter$|c$/],
  ["right",/wright$|right$|write$|rite$|ride$|r$/],
  ["left",/left$|lift$|lefft$|lef$|l$/],
];

// P1 may spell "for a" as "four eight". Require a completed altitude
// or position on one side and a named maneuver on the other. Never infer
// the altitude, runway or direction from the exercise.
const maneuver=/^(?:teardrop|touch and go|stop and go|full stop|low approach|go around|straight in|(?:left|right) (?:downwind|base|closed traffic)|departure)\b/i;
export function linksManeuver(previous,following){
  return /^(?:hundred|thousand|feet|ft|midfield|inbound|teardrop|\d{3,4})$/i.test(previous) && maneuver.test(following);
}
export function repairManeuverLinks(text){
  return text.replace(/\b(hundred|thousand|feet|ft|midfield|inbound|teardrop|at \d,?\d00)(,?\s+)(for|four|two)(?:\s+(eight|a))?\s+/gi,
    (original,prior,space,word,article,offset,input)=>{
      const following=input.slice(offset+original.length);
      if(!maneuver.test(following))return original;
      if(word.toLowerCase()==="two"){
        if(article || !/^(?:left|right) (?:downwind|base)\b/i.test(following))return original;
        return prior+space+"to ";
      }
      return prior+space+(article?"for a ":"for ");
    });
}

// The worker never receives the scenario. Use only the radio environment
// and the pilot's own words to separate a clipped leg from a runway crossing.
// In a mic test there is no aircraft state, so require an addressed pattern call.
export function repairPilotSpeech(text,airborneCTAF){
  text=repairManeuverLinks(text);
  if(airborneCTAF===false || /\b(?:ground|tower|taxi\w*|hold|holding|short|ramp|parking|via|cleared|crossing runway)\b/i.test(text))return text;
  if(airborneCTAF==null && !/\bfield traffic\b/i.test(text))return text;
  const report=text.replace(/\b(remain(?:ing)?|stay(?:ing)?)(?: in)?(?: the)? (traffic )?pattern\b/gi,
    (_,verb,traffic)=>verb+" in the "+(traffic||"")+"pattern");
  if(/\b(?:not|no|never|negative|unable|cancel|without)\b/i.test(report))return report;
  if(!airborneCTAF && !/\b(?:turning|in the (?:traffic )?pattern|closed traffic)\b/i.test(report))return report;
  // Both the side and the runway cue must be present. An earlier runway
  // would make "right" or "left" a possible parallel runway suffix.
  return report.replace(/\b(left|right)(?:[- ]hand(?:ed)?)? cross(?= (?:for )?runway\b)/i,
    (original,side,offset)=>/\brunway\b/i.test(report.slice(0,offset))?original:side+" crosswind");
}

// Only allow a digit to stand for a connector when the following words
// form a natural phrase with it. "2 follow" works, "2 full stop" does not.
const continuation={
  for:/^(?:(?:a|an|the) )?(?:(?:(?:north|south)?(?:east|west)|north|south)(?:bound)? )?(?:departure|take ?off|landing|full stop|touch and go|stop and go|low approach|option|spacing|pattern work|(?:left |right )?(?:closed traffic|traffic pattern|traffic|pattern))\b/i,
  to:/^(?:follow|join|avoid|land|depart|remain|cross|taxi|parking|make room|(?:the )?(?:(?:north|south)?(?:east|west)|north|south))\b/i
};

// A connector can end an existing number. An explicit "runway" opens
// a number slot before an intention ("runway to full stop"). Keep true
// connectors in "runway three to follow" and "runway two for departure".
export function startsRadioPhrase(word,phrase="",runwayDigits=null) {
  if(word!=="to" && word!=="for")return false;
  if(runwayDigits!==0 && continuation[word].test(phrase))return true;
  const next=phrase.split(" ",1)[0];
  if(/^(?:full|touch|stop|low|approach|option|departure|takeoff|landing|traffic|pattern|closed)$/.test(next)){
    if(runwayDigits===0)return false;
    if(runwayDigits===1 && word==="to" && /^(?:full|touch|stop|low|departure)$/.test(next))return false;
    return true;
  }
  return /^(?:follow|join|avoid|the|a|an|runway|taxi|north|south|east|west|northbound|southbound|eastbound|westbound|land|depart|remain|cross|parking)$/.test(next);
}

// "One for departure" normally means 1 for departure. Recover 14
// only when another transcript explicitly gives the same two sounds
// as digits in the same phrase. Never choose by the lesson's answer.
function corroboratesFour(number,next,support){
  let confirmed=false;
  for(const alt of support){
    const slots=alt.split(" runway ");
    if(slots.length!==2)continue;
    const [a,b,c]=slots[1].split(" ");
    if(b==="for"){
      if(/^\d+$/.test(a))return false;
      continue;
    }
    const value=b===next ? numbers.get(a) : c===next ? numbers.get(a+" "+b) : null;
    if(value!==number)return false;
    confirmed=true;
  }
  return confirmed;
}

// A designator is one complete number (1–36), optionally followed by
// one side. Test the full number first so "niner" is never "nine R".
function designator(spoken){
  const key=spoken.replaceAll(" ","");
  const plain=numbers.get(spoken) ?? numbers.get(key);
  if(plain)return {number:plain};
  const side=suffixes.find(([,pattern])=>pattern.test(key));
  if(!side)return null;
  const value=key.replace(side[1],"");
  const number=numbers.get(spoken.replace(side[1],"").trim()) ?? numbers.get(value);
  return number ? {number,side:side[0],value} : null;
}

// Speech engines can fuse a connector into the preceding digits, even
// across token boundaries ("one 14", "11 four", "114"). Split only in an
// explicit runway slot, with a complete designator on the left AND a
// matching phrase on the right. Never truncate numbers to fit the lesson.
const connectorEnd=/(?:4|four|fower|for|2|two|too|to)$/;
function splitRunwayPhrase(spoken,tail){
  const ending=spoken.match(connectorEnd)?.[0];
  if(!ending)return null;
  const word=(WORD_TO_DIGIT[ending] ?? ending)==="4" ? "for" : "to";
  const next=tail.replace(/^[\s,‑–-]+/,"").replace(/[\s‑–-]+/g," ");
  if(!continuation[word].test(next))return null;
  const prefix=spoken.slice(0,-ending.length).trim();
  const runway=designator(prefix);
  if(!runway)return null;
  return [runway.number,runway.side,word].filter(Boolean).join(" ");
}

function runwaySpeech(text,support){
  // A runway phrase, a bare readback, or the start of an instruction
  // opens a slot. A callsign, frequency, heading or position does not.
  const slot=/(?:\b(?:runway|cross(?:ing)?|hold(?:ing)? short(?: of)?|continu(?:e|ing)|cleared (?:to land|for takeoff)|correction|downwind|base|final)\b|^)[\s,.:–-]*/gi;
  let result="",cursor=0;
  const single=text.match(/\brunway\b/gi)?.length===1;
  for(const m of text.matchAll(slot)){
    const start=m.index+m[0].length;
    if(start<cursor)continue;
    const explicit=/^runway\b/i.test(m[0]);
    const part=text.slice(start).match(/^[a-z0-9]+(?:(?:[\s‑–-]+|,\s+(?=(?:4|four|fower|2|two|too)\b))[a-z0-9]+){0,3}/i)?.[0];
    if(!part)continue;
    // Try the longest local group first, e.g. "one to write", "1 too R",
    // "twelve wright", "12right". Do not consume a following instruction.
    const tokens=[...part.matchAll(/[a-z0-9]+/gi)];
    for(let i=tokens.length;i>0;i--){
      const spoken=tokens.slice(0,i).map(t=>t[0]).join(" ").toLowerCase();
      const key=spoken.replaceAll(" ","");
      // Use the same bounded number grammar with or without a parallel
      // suffix. Do this before the general number/phrase normalizer, so the
      // interpretation shown to the student includes the repaired number.
      const end=start+tokens[i-1].index+tokens[i-1][0].length;
      const runway=designator(spoken);
      if(!runway){
        const split=explicit && splitRunwayPhrase(spoken,text.slice(end));
        if(!split)continue;
        result+=text.slice(cursor,start)+split;
        cursor=end;
        break;
      }
      const {number,side,value}=runway;
      if(!side){
        // Without "runway", "final to ..." or "downwind for ..." may just
        // introduce an intention. Never infer a missing runway from these.
        if(!explicit || i>2)continue;
        const last=tokens[i-1][0].toLowerCase();
        const next=tokens[i]?.[0].toLowerCase();
        // A separately formatted digit gives us a boundary ("3 for right
        // closed traffic"). With undivided speech, "three for, right closed
        // traffic" can itself be Runway 34 followed by a pattern direction.
        const following=/^\d /.test(spoken) ? text.slice(end).trimStart().toLowerCase().replace(/[\s‑–-]+/g," ") : next;
        if(startsRadioPhrase(last,following,i-1)){
          if(i!==2 || last!=="for" || /^\d/.test(spoken) || !single ||
              !corroboratesFour(number,next,support))continue;
        }
        // Leave clear speech alone, including "niner" (never "nine R").
        if(!/\b(?:to|for)\b/.test(spoken) && (i>1 || /^\d+$/.test(key) ||
          WORD_TO_DIGIT[key] || COMPOUND_NUMS[key]))break;
        result+=text.slice(cursor,start)+number;
        cursor=end;
        break;
      }
      if(/^(to|for)$/.test(value) && !explicit)continue;
      if(/^\s+(?:traffic|closed|turn|downwind|base|crosswind|pattern)\b/i.test(text.slice(end)))continue;
      result+=text.slice(cursor,start)+number+" "+side;
      cursor=end;
      break;
    }
  }
  return result+text.slice(cursor);
}

const protectedWord=/^(?:no|not|never|negative|unable|cancel|cancelled|canceled|without|don|do|left|right|center|north|east|south|west|zero|one|two|three|four|five|six|seven|eight|nine|niner)$/i;
export function matchRadioPhrases(raw,{airport,alternatives=[],airborneCTAF}={}) {
  const {exact,fuzzy}=vocabulary(airport);
  // Only repair the station name in an addressed call. Preserve the role
  // spoken by the pilot and never turn "Squawk Field Tower" into "Squawk Tower".
  if(airport?.type==="towered"){
    raw=raw.replace(/^\s*([a-z]{3,10})[\s-]*(tower|ground|approach|departure)\b/i,
      (original,name,role)=>{
        const station=airport.freqs?.[role.toLowerCase()]?.label;
        return station?.startsWith("Squawk ") && squawkSound(name,false) ? station : original;
      });
  }
  const words=[...raw.matchAll(/[a-z0-9]+/gi)];
  const support=alternatives.map(s=>" "+s.toLowerCase().replace(/[^a-z0-9]+/g," ")+" ");
  let result="",cursor=0;
  for(let i=0;i<words.length;i++) {
    const start=words[i].index;
    let candidate;
    for(let j=Math.min(i+5,words.length);j>i;j--){
      const last=words[j-1],end=last.index+last[0].length;
      const span=raw.slice(start,end);
      if(/[^a-z0-9\s-]/i.test(span))continue;
      const key=compact(span);
      const phrase=exact.get(key);
      if(phrase){
        candidate={phrase,span,j,end};
        break;
      }
      if(j-i>=2 && words.slice(i,j).every(w=>w[0].length>1) && key.length>=9 && !/\d/.test(key) &&
          !words.slice(i,j).some(w=>protectedWord.test(w[0]))) {
        const sound=soundKey(key);
        const hits=fuzzy.filter(p=>sound===p.sound || (p.key.slice(0,3)===key.slice(0,3) &&
          near(key,p.key,support.some(s=>s.includes(" "+p.phrase.toLowerCase()+" "))?2:1)));
        if(hits.length===1)candidate={phrase:hits[0].phrase,span,j,end};
      }
    }
    if(!candidate)continue;
    const {phrase,span,end,j}=candidate;
    result+=raw.slice(cursor,start)+(span.toLowerCase()===phrase.toLowerCase()?span:phrase);
    cursor=end;
    i=j-1;
  }
  // Sequence numbers have their own cue, often immediately before
  // "runway". Do not let "number to" turn into a runway assignment.
  const repaired=(result+raw.slice(cursor)).replace(/\bnumber\s+(to|for)\b/gi,
    (_,word)=>"number "+WORD_TO_DIGIT[word.toLowerCase()]);
  const pattern=airport?.type==="towered"?false:airborneCTAF;
  return runwaySpeech(repairPilotSpeech(decodeRadioIntents(repaired,support),pattern),support);
}
