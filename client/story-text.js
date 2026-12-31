/** @import {Item} from "./ui.js" */

/** @param {Item} design */
export function audienceSummary(design){
  let count=0,shared=0;
  for(const page of design.pages)for(const section of page.sections){
    for(const block of section.blocks||[]){count++;if(block.public)shared++;}
    for(const widget of section.widgets)for(const note of widget.annotations||[]){
      count++;
      if(note.public)shared++;
    }
  }
  return count?"\nContent and events — "+(count-shared)+" members only, "+shared+
    " eligible for scoped services and, after dashboard approval, visitors.":"";
}

/** Return tokens only. Pasted HTML, links and image syntax stay literal.
 * @param {string} source */
export function inlineText(source){
  const pattern=/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\x60([^\x60\n]+)\x60/g;
  const tokens=[];
  let index=0;
  for(const match of source.matchAll(pattern)){
    if(index<match.index)tokens.push({kind:"text",text:source.slice(index,match.index)});
    tokens.push({kind:match[1]?"strong":match[2]?"em":"code",text:match[1]||match[2]||match[3]});
    index=match.index+match[0].length;
  }
  if(index<source.length)tokens.push({kind:"text",text:source.slice(index)});
  return tokens;
}

/** @param {string} source */
export function storyLines(source){
  /** @type {{kind:string,lines:string[]}[]} */
  const groups=[];
  for(const raw of source.split(/\r?\n/)){
    const line=raw.trim();
    if(!line)continue;
    if(line.startsWith("- ")){
      const previous=groups.at(-1);
      if(previous?.kind==="list")previous.lines.push(line.slice(2));
      else groups.push({kind:"list",lines:[line.slice(2)]});
    }else if(line.startsWith("## "))groups.push({kind:"heading",lines:[line.slice(3)]});
    else groups.push({kind:"paragraph",lines:[line]});
  }
  return groups;
}

/** Check local recovery drafts as well as validated server links.
 * @param {unknown} value */
export function documentationLink(value){
  if(typeof value!=="string"||!/^https:\/\//i.test(value)||/[\s\\\x00-\x1f\x7f]/.test(value))return null;
  try{
    const url=new URL(value);
    return url.username||url.password?null:url.href;
  }catch{return null;}
}

/** @param {Item[]} blocks @param {string} placement */
export function placedBlocks(blocks,placement){
  const selected=blocks.filter(b=>b.placement===placement);
  return [...selected.filter(b=>b.kind==="description"),...selected.filter(b=>b.kind!=="description")];
}

/** @param {Item[]} blocks @param {Item} item @param {number} step */
export function shiftedBlocks(blocks,item,step){
  const copy=blocks.slice();
  const peers=copy.filter(b=>b.placement===item.placement&&b.kind!=="description");
  const target=peers[peers.indexOf(item)+step];
  if(item.kind==="description"||!target)return copy;
  const index=copy.indexOf(item),other=copy.indexOf(target);
  [copy[index],copy[other]]=[copy[other],copy[index]];
  return copy;
}
