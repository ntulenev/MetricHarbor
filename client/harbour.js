import { svg } from "lit-html";

// One continuous fjord landscape. The navigation shows the eastern quay.
const boathouse = svg`
  <g id="boathouse">
    <path d="M0 0v-48l28-28 29 28V0z" fill="currentColor"/>
    <path d="M57 0v-48h27V0z" fill="currentColor"/>
    <path d="M57 0v-48h27V0z" fill="var(--hull)" opacity=".34"/>
    <path d="M-5-45l33-35h27l34 35H55L28-72-1-42z" fill="var(--roof)"/>
    <path d="M-6-47l34-36h28l33 35H59L28-78-4-44z" fill="var(--snow)"/>
    <path d="M7 0v-22h15V0m13 0v-22h14V0" fill="var(--hull)" opacity=".75"/>
    <path d="M9-30v-10h11v10zm27 0v-10h11v10zM23-50v-9h10v9zm41 20v-9h6v9zm12 0v-9h6v9z"
      fill="var(--lamplight)" stroke="var(--trim)" stroke-width="2"/>
    <path d="M0-26h56M28-59v9M14-40v10m28-10v10" stroke="var(--trim)" stroke-width="1.7"/>
  </g>`;

const trawler = svg`
  <g id="trawler">
    <g fill="none" stroke="var(--rigging)" stroke-linejoin="round">
      <path d="M8-22h178m-171 0v-18h46m77 0h46v18M27-40v18m18-18v18m126 0v-18" stroke-width="2"/>
      <path d="M17-29L83-192l96 163M23-24 83-145l65 118M131-104l52 74M132-93l-48-90" stroke-width="1.6"/>
      <path d="M83-24v-192m-26 77h52m22 112v-87" stroke-width="4"/>
      <path d="M67-177h32m-16-18 25 56-23 42" stroke-width="2"/>
    </g>
    <path d="M85-211l28 6-28 6z" fill="var(--red)"/>
    <path d="M59-22v-33h15l5-25h42l7 25h13v34z" fill="var(--trim)"/>
    <path d="M73-80h53v-5H73zM90-86v-8h8v8" fill="var(--rigging)"/>
    <path d="M80-61l3-14h10v14zm17 0v-14h11v14zm15 0v-14h7l4 14z" fill="var(--lamplight)"/>
    <path d="M68-37v-10h11v10m6 0v-10h11v10m8 14v-24h14v24m6-14v-10h9v10" fill="var(--roof)"/>
    <path d="M0-34Q60-22 193-28L180 0H30Q11-6 0-34" fill="currentColor"/>
    <path d="M12-16q61 8 175 2L180 0H30Q21-4 12-16" fill="var(--hull)"/>
    <path d="M0-34Q60-22 193-28" fill="none" stroke="var(--trim)" stroke-width="4"/>
    <g stroke="var(--hull)" stroke-width="5" fill="none">
      <circle cx="45" cy="-19" r="6"/><circle cx="146" cy="-18" r="6"/>
    </g>
    <circle cx="83" cy="-216" r="3" fill="var(--lamplight)"/>
  </g>`;

// Reflections break into horizontal fragments as they get further from the quay.
const reflections = Array.from({ length: 28 }, (_, i) => svg`
  <path d="M${(i * 13) % 17 - 9} ${i * 5 + (i % 3)}h${9 + ((i * 11) % 20)}"
    stroke-width=${1 + (i % 3)} opacity=${1 - i / 31} />`);

/** @param {boolean} [compact] */
export function harbour(compact = false) {
  // The navigation crops the western quay. Avoid cloning offscreen SVG groups
  // (especially the many reflected paths) on every direct dashboard open.
  const left=compact?796:0;
  /** @param {number} count @param {number} width @param {(i:number)=>number} at */
  const visible=(count,width,at)=>Array.from({length:count},(_,i)=>i).filter(i=>at(i)+width>=left);
  return svg`<svg class="harbour" aria-hidden="true" focusable="false"
    viewBox=${compact ? left+" -24 644 644" : "0 -20 1440 640"}
    preserveAspectRatio=${compact ? "xMaxYMin slice" : "xMaxYMax slice"} xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${boathouse}${trawler}
      <linearGradient id="water" x2="0" y2="1">
        <stop stop-color="var(--shallows)"/>
        <stop offset="1" stop-color="var(--deep)"/>
      </linearGradient>
      <radialGradient id="halo">
        <stop stop-color="var(--sunlight)" stop-opacity=".58"/>
        <stop offset="1" stop-color="var(--sunlight)" stop-opacity="0"/>
      </radialGradient>
      <g id="reflection" stroke="var(--lamplight)">${reflections}</g>
    </defs>
    <g fill="var(--snow)" class="stars">
      ${visible(52,2,i=>(137*i)%1440).map(i => svg`
        <circle cx=${(137 * i) % 1440} cy=${(i * i * 7) % 293} r=${1 + (i % 5) / 4}/>`)}
    </g>
    <circle cx="972" cy="139" r="135" fill="url(#halo)"/>
    <g fill="var(--snow)" opacity=".36">
      <path d="M776 173q43-11 75-9 29-20 84 1l111 8zM601 234q63-19 121-10l94 10z"/>
      <path d="M1128 88l75-10q44-22 107 0l100 10zM58 249l65-8q70-22 123 0l147 8z"/>
    </g>
    <circle cx="972" cy="139" r="48" fill="var(--sunlight)"/>
    <path stroke="var(--rigging)" fill="none" stroke-width="3" stroke-linecap="round"
      d="M713 145q12-2 16 6 2-9 15-13m27 28q8-1 12 5 2-8 12-10m48 41q9-2 12 4 2-7 11-9"/>
    <!-- Distant ridge and snowfields -->
    <path fill="var(--distance)" d="M0 279l83 17 74-23 145 30 48 24 129-55 51 24 60-8 73 37 108-56 52 6 112 56 239-85 266 38v137H0Z"/>
    <path fill="var(--snow)" d="M293 306l57 21 129-55 51 24 60-8 73 37-77-22-21 7-40-7 23 30-69-45-21 24-12-5-88 38ZM670 323l101-54 52 6 112 56-113-43-26 11-19-20-42 32 7-14z"/>
    <path fill="var(--ridge)" d="M0 246l102 40 77 17 69 36 80-14 189 59 94-23 167 26 113-63 95-25 127-81 67-10 55-32 44 14 60-18 101 32v227H0Z"/>
    <path fill="var(--rock)" d="M683 410l141-37 84-34 75-17 64-37 24-1 28-28 68-30-31 45 42-11 57-84 44 14 60-18 101 32v215H683Z"/>
    <path fill="var(--snow)" d="M798 379l93-55 95-25 127-81 67-10 55-32 44 14 60-18 101 32v42l-43-32-53-16-24 44-5-27-50 52 22-53-50-20-26 42-10-12-43 43 20-40-62 32-35 42 13-27-52 28-43 28 11-19-73 26z"/>
    <path fill="var(--ridge)" d="M1050 371l90-57 48-40-29 45 34-18 44-83 20 24-15 33 73-43-58 73 62-26 25-53 53 24 43 8v139z"/>
    <path fill="var(--snow)" opacity=".72" d="M0 246l102 40 77 17 69 36 80-14 126 41-128-25-77 12-70-34-33 10-98-44 50 38-98-47zM1105 340l67-54-16 29-13-1zm129-100l4 21-21 27 5-23-23 35zm128 31l46-22 32 8v29l-33-20z"/>
    <path fill="var(--forest)" d="M0 313l52 7 110 33 70-6 74 21 66-6 140 41 156-12 126 9 59-21 123-27 90-14 98-30 50 6 78-36 148 24v130H0Z"/>
    <path fill="url(#water)" d="M0 406h1440v214H0z"/>
    <!-- Fishing village on the far shore -->
    ${visible(60,24,i=>i*24).map(i => svg`
      <use href="#boathouse" transform="translate(${i * 24} ${404 - (i % 6)}) scale(${0.17 + (i % 5) * 0.023})"
        color=${["var(--red)", "var(--trim)", "var(--roof)", "var(--ochre)"][i % 4]} />`)}
    <path d="M0 413h362l80 8-209 34H0zm1155 17 285-2v106l-210-30-240-37z" fill="var(--rock)" opacity=".68"/>
    <path d="M0 439l390-12-72 33-318 47zm1440 10-328-3-60 21 388 71z" fill="var(--hull)" opacity=".42"/>
    ${visible(25,24,i=>i*59).map(i => svg`
      <use href="#reflection" opacity=".55"
        transform="translate(${i * 59} 406) scale(.5 ${0.14 + (i % 5) * 0.08})"/>`)}
    <path d="M546 411l31-8h57l34 10z" fill="var(--hull)"/>
    <g transform="translate(605 403)">
      <path d="M-19 0l9-80h20L19 0z" fill="var(--trim)"/>
      <path d="M-16-29l3-25h26l3 25zM-14-79v-18l14-10 14 10v18z" fill="var(--red)"/>
      <path d="M-18-79h36m-18-22v-18" stroke="var(--hull)" stroke-width="4"/>
      <path d="M-10-83v-11h20v11" fill="var(--lamplight)"/>
      <circle cy="-89" r="44" fill="url(#halo)"/>
    </g>
    <!-- Old wharves -->
    <path fill="var(--hull)" d="M0 411h369v11H0zm1108 21h332v16h-332z"/>
    ${Array.from({ length: compact ? 0 : 6 }, (_, i) => svg`
      <use href="#boathouse" transform="translate(${i * 62 - 9} 413) scale(${i % 2 ? 0.72 : 0.86})"
        color=${["var(--ochre)", "var(--red)", "var(--trim)"][i % 3]} />`)}
    <use href="#boathouse" x="1124" y="433" color="var(--red)"/>
    <use href="#boathouse" transform="translate(1206 433) scale(1.28)" color="var(--ochre)"/>
    <use href="#boathouse" transform="translate(1310 433) scale(1.18)" color="var(--red)"/>
    <use href="#boathouse" transform="translate(1400 433) scale(1.42)" color="var(--trim)"/>
    ${[2, 88, 122, 161, 225, 304, 355, 1128, 1184, 1253, 1341, 1426].filter(x=>x+40>=left).map((x) => svg`
      <g transform="translate(${x} ${x > 500 ? 432 : 410})">
        <path d="M-5-12h10v45H-5z" fill="var(--rigging)"/>
        <path d="M-5-12h10" stroke="var(--snow)" stroke-width="4"/>
        <use href="#reflection" y="35" opacity=".84"/>
      </g>`)}
    <path d="M0 497l210-35 152 6-84 16-157 11zm833-3 238-16 45 14-181 19-43-4 63-8z"
      fill="var(--hull)" opacity=".65"/>
    <use href="#trawler" transform="translate(365 467) scale(-.74 .74)" color="var(--trim)"/>
    <use href="#trawler" transform="translate(168 498) scale(-1.3 1.3)" color="var(--red)"/>
    <use href="#trawler" transform="translate(1188 467) scale(-.72 .72)" color="var(--ochre)"/>
    <use href="#trawler" transform="translate(851 489) scale(1.22)" color="var(--red)"/>
    <use href="#reflection" x="604" y="414"/>
    <use href="#reflection" x="954" y="491" opacity=".65"/>
    <use href="#reflection" x="1386" y="447"/>
    <g stroke="var(--snow)" opacity=".42" stroke-linecap="round">
      ${visible(110,80,i=>(i*173)%1440).map(i => svg`
        <path d="M${(i * 173) % 1440} ${457 + (i * 73) % 161}h${9 + (i * 31) % 68}" stroke-width=${1 + (i % 3) * .6}/>`)}
    </g>
  </svg>`;
}
