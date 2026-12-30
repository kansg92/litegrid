const paths = {
  grid:'M3 4h18v16H3z M3 10h18 M3 15h18 M10 4v16',
  down:'M12 4v16 M5 13l7 7 7-7',
  external:'M5 19 19 5 M6 5h13v13',
  code:'m7 6-6 6 6 6 M17 6l6 6-6 6 M14 4l-4 16',
  copy:'M8 8h12v13H8z M15 5V3H3v13h2',
  edit:'m4 16 13-13 4 4-13 13-5 1z M14 6l4 4',
  layers:'m2 7 10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  pin:'M4 3h16v18H4z M10 3v18 M4 9h16',
  chart:'M3 20h18 M6 16v-5 M12 16V4 M18 16V8',
  db:'M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0 M3 6v12a9 4 0 0 0 18 0V6 M3 12a9 4 0 0 0 18 0',
  palette:'M12 3a9 9 0 1 0 0 18c4 0-2-6 4-6 8 0 6-12-4-12z M7 11h.5 M10 7h.5 M15 8h.5',
  reset:'M3 5v6h6 M3 11a9 9 0 1 1 2 7',
  download:'M12 3v12 M6 9l6 6 6-6 M4 15v5h16v-5',
  expand:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0 M15 15l6 6'
}
export const icon = name => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))

// Draw stacked plates and individually raised cells with a common isometric projection.
const face = (x,y,w,h,d,top,left,right,rx=6) => {
  const a=w*.49, b=h*.49
  return `<g transform="translate(${x} ${y})">
    <path d="M${-h} ${b}l${w} ${a}v${d}l${-w} ${-a}z" fill="${left}"/>
    <path d="M${w} ${a}l${-h} ${b}v${d}l${h} ${-b}z" fill="${right}"/>
    <rect transform="matrix(1 .49 -1 .49 0 0)" width="${w}" height="${h}" rx="${rx}" fill="${top}" stroke="#fff" stroke-opacity=".7" stroke-width="1.6"/>
  </g>`
}
let art = `<defs>
<linearGradient id="ocean" x2="1" y2=".5"><stop stop-color="#86eab2"/><stop offset="1" stop-color="#3ecd7d"/></linearGradient>
<linearGradient id="glass" x2=".7" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#e0faeb"/></linearGradient>
<filter id="blur" x="-50%" width="200%" y="-100%" height="300%"><feGaussianBlur stdDeviation="14"/></filter>
<pattern id="mesh" width="94" height="46" patternUnits="userSpaceOnUse"><path d="M0 0 94 46 M94 0 0 46" stroke="#83e9af" opacity=".25" fill="none"/><circle cx="47" cy="23" r="2" fill="#aef1cb"/></pattern>
<radialGradient id="fade"><stop offset=".45" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
<mask id="mask"><ellipse cx="280" cy="178" rx="385" ry="220" fill="url(#fade)"/></mask>
</defs><rect x="-100" y="-42" width="760" height="440" fill="url(#mesh)" mask="url(#mask)"/>
<path d="m275 140 202 98-202 98-202-98z" fill="#4ecb85" opacity=".28" filter="url(#blur)"/>`
art+=face(275,119,191,191,10,'#b5f2cf','#99edbd','#79e4a8',11)
art+=face(275,93,191,191,10,'url(#ocean)','#69e49e','#3abb72',11)
art+=face(275,64,191,191,12,'url(#glass)','#cdf6df','#a9edc6',10)
for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const raised=i===2&&j===1
  const green=raised||j===2||i===2
  const x=275+46*(i-j), y=64+22.54*(i+j)
  if(raised)art+=face(x,y,43,43,1,'#a9f0c8','#abc','#abc')
  if(!raised)art+=face(x,y-(green?15:6),43,43,green?15:6,green?'url(#ocean)':'#ffffff',green?'#6be5a0':'#e6fbef',green?'#3fc178':'#c3f4d8')
}
art+=`<path d="M278 110v42M364 110v42M321 132v42" stroke="#75e7a7" stroke-dasharray="4 4"/>`
art+=face(321,57,43,43,32,'url(#ocean)','#61e39a','#34bf71')
art+=`<path d="m306 78 11 6 20-12" stroke="white" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
for(const [x,y] of [[87,114],[456,74],[496,226]]) art+=face(x,y,12,12,12,'#9eeec1','#6ce5a1','#4bd989',2)
document.querySelector('#art').innerHTML=art
