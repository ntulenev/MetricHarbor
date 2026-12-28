/** @param {string} hex */
function rgb(hex){
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
}

/** @param {string} hex */
function luminance(hex){
  const [red,green,blue]=rgb(hex).map(n=>n/255)
    .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return 0.2126*red+0.7152*green+0.0722*blue;
}

/** @param {string} panel @param {string[]} candidates */
export function paletteFor(panel,candidates){
  const background=luminance(panel)+0.05;
  /** @type {string[]} */
  const colors=[];
  for(const color of candidates){
    if(!/^#[\da-f]{6}$/i.test(color))continue;
    const ratio=(luminance(color)+0.05)/background;
    if(Math.max(ratio,1/ratio)<3)continue;
    const components=rgb(color);
    if(colors.some(c=>Math.hypot(...rgb(c).map((value,i)=>value-components[i]))<48))continue;
    colors.push(color);
  }
  return colors;
}

/** @param {(number|null)[]} values @param {number} index */
export function isolatedPoint(values,index){
  return values[index]!=null&&values[index-1]==null&&values[index+1]==null;
}
