// Optional local playback. Never write audio to storage or transmit it to a server.
export function localClips() {
  const clips=new Map();
  let counter=0;
  function clear() {
    for(const url of clips.values())URL.revokeObjectURL(url);
    clips.clear();
  }
  function attach(player,id) {
    const url=clips.get(id);
    if(url){player.src=url;player.hidden=false}
  }
  function keep(blob) {
    const id=++counter;
    clips.set(id,URL.createObjectURL(blob));
    return id;
  }
  return {clear,attach,keep};
}
