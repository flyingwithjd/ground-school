import { buildCallsign, spellString } from "./callsign.js?v=0a356342a3";
import { lessons } from "../data/decisions.js?v=0a356342a3";
import { esc } from "../../js/core/util.js?v=0a356342a3";

export const questions = lessons.flatMap(([topic,section,items],group)=>items.map(([text,prompt,answer,other,why],i)=>({
  topic,section,text,prompt,answer,other,why,group,id:group+"-"+i
})));

export function identificationRound(store) {
  const own = buildCallsign(store.tail, store.type);
  return [0,1,2,0,3].map(offset=>{
    const digit = (Number(own.body[0]) || 0) % 9;
    const target = offset ? buildCallsign("N"+((digit+offset-1)%9+1)+own.body.slice(1),own.type) : own;
    const yes="Acknowledge the handoff", no="Keep listening";
    return {topic:"Was that for you?",section:"4_2",
      text:target.fullSpoken+", contact Tower one one eight point one.",
      prompt:"You’re "+own.displayFull+". Was that for you?",
      answer:offset ? no : yes, other:offset ? yes : no,
      why:offset ? "That was for "+target.displayFull+". Compare the first digit with "+own.displayFull+"." : "The entire callsign matches "+own.displayFull+"."};
  });
}

export function phoneticRound() {
  const pick=letters=>letters[Math.floor(Math.random()*letters.length)];
  return Array.from({length:5},()=>{
    const letters="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const first=pick(letters), last=pick(letters);
    const code=first+pick("0123456789")+last;
    return {topic:"Phonetics and numbers",section:"4_2",text:spellString(code),
      prompt:"Which three characters did you hear?",answer:code,
      other:code.slice(0,2)+pick(letters.replace(last,"")),why:code+" sounds like "+spellString(code)+"."};
  });
}

export function startDrill({queue,main,store,save,audio,home}) {
  let index=0;
  const errors=[];
  function render() {
    audio.stop();
    window.scrollTo(0,0);
    const q=queue[index];
    if (!q) {
      main.innerHTML = '<section class="rd-debrief"><span class="label">Listening debrief</span><h1 class="ul">'+(queue.length-errors.length)+' of '+queue.length+' correct</h1>'+
        errors.map(e=>'<article class="rd-card"><h3>'+esc(e.prompt)+'</h3><p>'+esc(e.answer)+'</p><p class="dim">'+esc(e.why)+'</p></article>').join("")+
        '<div class="btns mt">'+(errors.length?'<button class="btn pri" id="again">Practice missed calls</button>':'')+'<button class="btn" id="home">Back to Radio</button></div></section>';
      main.querySelector("#home").onclick=home;
      const again=main.querySelector("#again");
      if (again) again.onclick=()=>startDrill({queue:errors,main,store,save,audio,home});
      return;
    }
    const options=Math.random()<.5?[q.answer,q.other]:[q.other,q.answer];
    const reveal=!audio.speechSupported() || audio.isMuted() || store.mode==="learn";
    const url="https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap"+q.section.replace("_","_section_")+".html";
    main.innerHTML='<section class="rd-debrief rd-drill"><span class="label">'+esc(q.topic)+' · '+(index+1)+' / '+queue.length+'</span>'+
      '<progress max="'+queue.length+'" value="'+index+'"></progress><h1 tabindex="-1">'+esc(q.prompt)+'</h1>'+
      '<div class="btns"><button class="btn" id="listen">↻ Replay</button><button class="btn" id="transcript">Transcript</button></div>'+
      '<blockquote '+(reveal?"":"hidden")+'>'+esc(q.text)+'</blockquote>'+
      '<label class="label" for="scratch">Scratchpad</label><input id="scratch" placeholder="Jot down what you hear" autocomplete="off">'+
      options.map((t,i)=>'<button class="rd-answer" data-choice="'+i+'">'+esc(t)+'</button>').join("")+
      '<div role="status" id="coach"></div></section>';
    main.querySelector("h1").focus();
    const block=main.querySelector("blockquote");
    const play=()=>audio.speak({text:q.text,role:q.group===1 || q.group===6?"traffic1":"tower",realism:store.realism,clean:store.clean,speed:store.rate,volume:[1,6].includes(q.group)?store.trafficVolume:store.radioVolume,onNoVoice:()=>block.hidden=false});
    main.querySelector("#listen").onclick=()=>{audio.unlock();play()};
    main.querySelector("#transcript").onclick=()=>block.hidden=!block.hidden;
    main.querySelectorAll("[data-choice]").forEach(btn=>btn.onclick=()=>{
      audio.stop();
      const good=options[+btn.dataset.choice]===q.answer;
      if (!good) errors.push(q);
      if (q.id) { store.drills[q.id]=good; save(store); }
      block.hidden=false;
      main.querySelectorAll("[data-choice]").forEach(b=>{
        b.disabled=true;
        if (options[+b.dataset.choice]===q.answer) b.classList.add("correct");
        else if (b===btn) b.classList.add("incorrect");
      });
      main.querySelector("#coach").innerHTML='<p><b>'+(good?"Correct. ":"Review this one. ")+'</b>'+esc(q.why)+'</p><a href="'+url+'" target="_blank" rel="noopener">FAA AIM '+q.section.replace("_","–")+' ↗</a><button class="btn pri" id="next">'+(index+1===queue.length?"Debrief":"Next")+' →</button>';
      main.querySelector("#next").onclick=()=>{index++;render()};
      main.querySelector("#next").focus();
    });
    play();
  }
  render();
}
