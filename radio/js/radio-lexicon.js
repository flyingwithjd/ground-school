// Shared speech vocabulary. Choose by airport environment, never by the answer
// key. Each row is a spoken phrase followed by its common dictation variants.
const common=[
  ["Skyhawk","sky hawk"],["Foxtrot","fox trot"],["runway","run way","runaway"],
  ["downwind","down wind","down win","down when","down went","town wind","down wend"],
  ["crosswind","cross wind","cross win","cross when"],["midfield","mid field","mid filled"],
  ["upwind","up wind","up win"],["full stop","full stock","fall stop"],
  ["touch and go","touching go","touch n go","touch and goal","touch in go"],
  ["stop and go","stop n go"],["go around","go a round","go round"],
  ["going around","going a round"],["straight in"],["inbound","in bound"],
  ["right downwind","write downwind","wright downwind"],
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

// A clipped initial S or weak W is common in "Squawk". Require the field
// sound too and restrict the relaxed match to the two airport slots.
export function matchFieldName(text) {
  const repair=(original,name,field)=>{
    const syllable=soundKey(name);
    if(!/^(?:s?kw[ao][kt]|sk[ao][kt]|rok)$/.test(syllable) || soundKey(field).replace(/led$/,"ld")!=="fild")return original;
    return "Squawk Field";
  };
  return text.replace(/^\s*([a-z]{3,10})[\s-]*((?:f|ph)[a-z]{3,6})\b(?=[\s,.:;-]+traffic\b)/i,repair)
    .replace(/\b([a-z]{3,10})[\s-]*((?:f|ph)[a-z]{3,6})\b(?=(?:[\s,.-]+traffic)?[\s,.!?]*$)/i,repair);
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
    callsign?.fullSpoken,callsign?.abbrevSpoken].filter(Boolean))];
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
const protectedWord=/^(?:no|not|never|negative|unable|cancel|cancelled|canceled|without|don|do|left|right|center|north|east|south|west|zero|one|two|three|four|five|six|seven|eight|nine|niner)$/i;
export function matchRadioPhrases(raw,{airport,alternatives=[]}={}) {
  const {exact,fuzzy}=vocabulary(airport);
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
  return result+raw.slice(cursor);
}
