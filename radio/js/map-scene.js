import {createAirportDiagram} from "./diagram.js?v=23ba438014";

// Render the same lesson at checkpoint positions without a WebGL context.
export function createMapScene(host,airport) {
  host.replaceChildren();
  host.classList.add("rd-map-only");
  const diagram=createAirportDiagram(host,airport);
  let own={},traffic=[];
  function placeAtNode(id) {
    const n=airport.nodes[id];
    own={...n,onGround:n.ground,moving:false};
    diagram.updateOwnship(n.x,n.z,n.hdg,n.ground);
  }
  function setTraffic(list) {
    traffic=list.map(t=>({...t,...airport.nodes[t.nodeId]}));
    diagram.setTraffic(traffic);
  }
  const noop=()=>{};
  return {
    placeAtNode,setTraffic,getState:()=>own,getTrafficPositions:()=>traffic,
    addTraffic:t=>setTraffic([...traffic,t]),removeTraffic:id=>setTraffic(traffic.filter(t=>t.id!==id)),
    animateToNodes(path,{onDone}){placeAtNode(path.at(-1));queueMicrotask(onDone)},
    animateTraffic(moves,{onDone}) {
      setTraffic(traffic.map(t=>{
        const end=moves.find(m=>m.id===t.id)?.path.at(-1);
        return end?{...t,nodeId:typeof end==="string"?end:null,...(typeof end==="object"?end:{})}:t;
      }));
      queueMicrotask(onDone);
    },
    focusSpeaker:diagram.setActiveSpeaker,clearSpeakerFocus:()=>diagram.setActiveSpeaker(null),
    setRouteHint:diagram.setRouteHint,setSpeakerFocusListener:noop,flashIncursion:noop,
    skipAnimation:noop,setCamMode:noop,destroy:noop
  };
}
