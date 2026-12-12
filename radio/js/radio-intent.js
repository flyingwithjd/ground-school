// Voice only. Decode phrases independently of the flight, assigned runway
// and answer key. Each path must account for every word it consumes.
import {pronunciations} from "../data/pronunciations.js?v=e464574498";

const sounds={};
for(const [part,groups] of Object.entries(pronunciations)){
  sounds[part]=new Map();
  for(const [cost,words] of Object.entries(groups)){
    for(const word of words.split(" "))sounds[part].set(word,Number(cost));
  }
}

// Phrase, pronunciation components, maximum cost without corroboration.
// No sound-based guesses for clearances, callsigns, numbers or directions.
const rules=[
  ["downwind","down wind",5],["upwind","up wind",5],["crosswind","cross wind",5],
  ["base","base",0],["final","final",0],["midfield","mid field",3],
  ["runway","run way",0],["inbound","in bound",0],["straight in","straight in",0],
  ["full stop","full stop",3],["touch and go","touch and go",4],
  ["stop and go","stop and go",3],["low approach","low approach",0],
  ["closed traffic","closed traffic",2],["traffic pattern","traffic pattern",0],
];
const starts=new Map();
function add(first,rule){
  if(!starts.has(first))starts.set(first,[]);
  starts.get(first).push(rule);
}
for(const [phrase,pattern,budget] of rules){
  const [first,...rest]=pattern.split(" ");
  for(const [word,cost] of sounds[first])add(word,{phrase,rest,cost,budget});
  // Fused compounds such as "downwon" can be absent from a dictionary.
  if(rest.length===1 && !phrase.includes(" ")){
    for(const [last,cost] of sounds[rest[0]])add(first+last,{phrase,rest:[],cost,budget});
  }
}

const sides=new Map([["lift","left"],["ride","right"]]);
for(const side of ["left","right"])for(const word of sounds[side].keys())sides.set(word,side);
const legCue=/^(?:turning|entering|joining|extend|extending|report|midfield|established)$/;
const measure=/^(?:\d+\w*|zero|oh|one|won|two|too|three|tree|four|five|six|seven|eight|nine|niner|hundred|thousand|miles?|nm|feet|foot|ft|point|degrees?|o'clock)$/;
const protectedWord=/^(?:not|no|never|negative|unable|cancel|don|wont|won't|without)$/;
const windLegs=new Set(["downwind","crosswind","upwind"]);

function permitted(rule,cost,words,i,end,support,sideIndex){
  const {phrase,budget}=rule;
  const side=sides.get(words[sideIndex]),prev=words[i-1],next=words[end];
  const wind=windLegs.has(phrase);
  if(wind || phrase==="base" || phrase==="final"){
    // A number may sound like the last syllable of "wind" only inside
    // a pattern report. Preserve "cross one four", distances and altitudes.
    const cue=words[side?sideIndex-1:i-1];
    if(protectedWord.test(cue))return false;
    const runway=next==="runway" || next==="for" && words[end+1]==="runway";
    if(!side && !legCue.test(prev) && !runway)return false;
    if(wind && /^(?:one|won|1)$/.test(words[end-1])){
      if(!side && !legCue.test(prev))return false;
      if(next==="and" && /^(?:a|one|half)$/.test(words[end+1]))return false;
      if(measure.test(next) || /^(?:to|for)$/.test(next) && measure.test(words[end+1]))return false;
      if(phrase==="crosswind" && (!side || measure.test(cue)))return false;
    }
  }
  if(cost<=budget)return true;
  // More distant sounds require a second reading of the same phrase.
  // It can confirm a local match, never replace the rest of the call.
  const value=(side?side+" ":"")+phrase;
  return cost<=budget+4 && support.some(s=>s.includes(" "+value+" "));
}

export function decodeRadioIntents(text,support=[]){
  const tokens=[...text.matchAll(/[a-z0-9']+/gi)];
  const words=tokens.map(t=>t[0].toLowerCase());
  let output="",cursor=0;
  for(let i=0;i<words.length;i++){
    const options=starts.get(words[i]);
    if(!options)continue;
    const sideIndex=/^(?:hand|handed)$/.test(words[i-1])?i-2:i-1;
    let best=null,tied=false;
    for(const rule of options){
      const end=i+1+rule.rest.length;
      if(end>words.length)continue;
      let cost=rule.cost;
      for(let j=0;j<rule.rest.length;j++){
        const part=rule.rest[j],word=words[i+j+1];
        const sound=part==="wind" && word==="1"?"one":word;
        cost+=sounds[part].get(sound)??Infinity;
      }
      if(!Number.isFinite(cost) || !permitted(rule,cost,words,i,end,support,sideIndex))continue;
      if(!best || cost<best.cost){
        best={phrase:rule.phrase,end,cost};
        tied=false;
      }else if(cost===best.cost && best.phrase!==rule.phrase)tied=true;
    }
    if(!best || tied)continue;
    const {phrase,end}=best;
    const side=(windLegs.has(phrase) || phrase==="base" || phrase==="closed traffic") && sides.get(words[sideIndex]);
    const start=tokens[side?sideIndex:i].index,last=tokens[end-1],stop=last.index+last[0].length;
    const original=text.slice(start,stop);
    if(start<cursor || /[^a-z0-9\s‑–-]/i.test(original))continue;
    const value=side?side+" "+phrase:phrase;
    output+=text.slice(cursor,start)+(original.toLowerCase()===value?original:value);
    cursor=stop;
    i=end-1;
  }
  return output+text.slice(cursor);
}
