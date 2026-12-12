// Replay fixed transcripts in grading/layout tests, independently of audio or
// recognition confidence. radio-pilot.mjs covers real P1 and transcript review.
export async function replayTranscripts(page){
  await page.route(/\/radio\/js\/pilot-speech\.js(\?.*)?$/,route=>route.fulfill({
    contentType:"text/javascript",
    body:"export "+pilotSpeech.toString()
  }));
}
function pilotSpeech(){
  let call;
  return {
    phase:"ready",ready:true,supported:true,progress:100,
    watch(fn){fn()},
    isListening:()=>!!call,
    start(opts){call=opts;opts.onReady?.()},
    cancel(){call=null},
    stop(){
      const c=call;
      call=null;
      c?.onEnd(window.heard||"",window.others||[]);
    }
  };
}
