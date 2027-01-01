import {html,heading} from "./ui.js";
import {exportStandard} from "./export-standard.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function standards(ctx){
  if(ctx.project.role!=="admin"||ctx.project.archived)return;
  const exporter=await exportStandard(ctx);
  ctx.show(html`${heading("Project standards",html`<button @click=${ctx.refresh}>Project setup</button>`)}
    ${exporter}`);
}
