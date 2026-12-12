// Lightweight linework shared by both training surfaces. All diagrams here are decoration.
const svg=(view,body,cls="")=>`<svg class="${cls}" aria-hidden="true" focusable="false" viewBox="${view}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join("");

export function horizon(){
  const ridge=(x,k)=>92+Math.sin(x*.011+1.6*k)*20+Math.sin(x*.029+3*k)*12+
    Math.sin(x*.071-k)*4+Math.sin(x*.137)*2-(x>520?(x-520)/8:0);
  const mesh=repeat(2,k=>{
    const point=(i,j)=>{
      const x=i*13,y=ridge(x,k)+k*23;
      return `${x},${Math.round(y+(202-y)*Math.pow(j/10,1.32))}`;
    };
    const line=j=>repeat(65,i=>point(i,j)+" ");
    return `<path fill="#101923" stroke="none" d="M${line(0)}V204H0Z"/>
      <g opacity="${k?.38:.23}" stroke-width=".8">
      ${repeat(11,j=>`<path d="M${line(j)}"/>`)}
      ${repeat(65,i=>`<path d="M${point(i,0)} L${i*15-88},204"/>`)}
      </g>`;
  });
  return svg("0 0 832 204",mesh,"terrain");
}
export function rose(){
  return svg("-216 -216 432 432",`<circle r="201" opacity=".32"/><circle r="168" opacity=".25" stroke-dasharray="2 6"/>
    ${repeat(120,i=>`<path transform="rotate(${3*i})" d="M0 -201v${i%10===0?14:i%5===0?9:4}" opacity="${i%5===0?.8:.42}"/>`)}
    <path stroke="none" fill="var(--acc)" d="M-5-212h10L0-202Z"/>`,"bearing-rose");
}
const route=`<g transform="translate(94 60) rotate(-26) scale(.72)">
  <rect x="-7" y="-54" width="14" height="108" fill="#252e38" stroke-width="1.2"/>
  <path d="M0-41V41" stroke-dasharray="5 5"/><path d="M-4-51v7m4-7v7m4-7v7m-8 88v7m4-7v7m4-7v7"/>
  <path stroke="#8995a6" d="M7-47h13v94H7M20 0H7M20 25H7M20-20H7"/><path stroke="var(--gold)" d="M0-19v-43a22 22 0 0 0-44 0v115a22 22 0 0 0 44 0V32" stroke-dasharray="4 4" stroke-width="1.7"/>
  <path d="M0-15 2-7 11-3 11 0 2-2 1 6 5 9 5 11 0 10-5 11-5 9-1 6-2-2-11 0-11-3-2-7Z" transform="translate(-44 7) rotate(180)" stroke="var(--acc)" fill="var(--acc)"/></g>`;
const tower=`<path d="M60 113H99L91 60H68ZM66 62H93M75 63l-4 46m13-46 4 46M64 83H95m-31 4h31M62 102H98M54 55h51v5H54zM51 34H108L100 55H59ZM56 34l5-5h37l5 5M79 29V14M91 29V19M68 29V23"/>
<path stroke="var(--gold)" fill="#ffad4222" d="M56 37h47l-5 14H61ZM66 37l3 14m10-14v14m13-14-3 14"/>
<g stroke="var(--acc)" stroke-width="1.8"><circle cx="79" cy="13" r="2" fill="var(--acc)"/>
<path d="M72 7q-6 6 0 12m14-12q6 6 0 12M66 3q-10 10 0 20M92 3q10 10 0 20"/>
</g><path opacity=".44" d="M20 113H138M32 108H55M110 108H130M35 53H8M40 48H25M115 68h36m-40 5h24"/>`;
const test=`<g transform="rotate(13 80 60)"><rect x="46" y="12" width="70" height="94" rx="5" fill="#151c24"/>
<path d="M61 22H52v77h58V22h-9M66 27V10h9a6 6 0 0 1 12 0h9v17Z"/>
<g stroke="var(--gold)" stroke-width="2">${repeat(3,i=>`<path transform="translate(0 ${19*i})" d="M61 41l4 4 7-9"/>`)}</g>
${repeat(3,i=>`<path opacity=".72" transform="translate(0 ${19*i})" d="M78 40h23m-23 5h16"/>`)}
<path stroke="var(--acc)" d="M124 33h6v51l-3 9-3-9ZM124 38h6m-6 45h6"/></g>`;
const radar=`<circle cx="80" cy="60" r="49"/><circle cx="80" cy="60" r="36" opacity=".5"/><circle cx="80" cy="60" r="21" opacity=".5"/><path d="M80 5v110M25 60h110" stroke-dasharray="3 4" opacity=".55"/><path d="M80 60l31-38a49 49 0 0 1 18 38Z" fill="#ffad4222" stroke="none"/><path d="M80 60l31-38" stroke="var(--acc)" stroke-width="2"/><g fill="var(--gold)" stroke="none"><circle cx="53" cy="78" r="3"/><circle cx="97" cy="45" r="3"/><circle cx="57" cy="31" r="2"/></g>`;
export function drawing(key){
  return svg("0 0 160 120",`<g stroke-width="1.35">${({route,tower,test,radar})[key]||route}</g>`,"etch");
}
