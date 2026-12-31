import {html,render} from "./ui.js";

/** @param {string} title @param {any} fields @param {AbortSignal} signal
 * @param {(data:Record<string,string>)=>void} apply */
export function storyDialog(title,fields,signal,apply,shared=/** @type {boolean|null} */(false)){
  const dialog=document.createElement("dialog");
  dialog.className="story-dialog";
  dialog.setAttribute("aria-label",title);
  document.body.append(dialog);
  const close=()=>dialog.close();
  signal.addEventListener("abort",close,{once:true});
  dialog.addEventListener("close",()=>{
    signal.removeEventListener("abort",close);
    dialog.remove();
  },{once:true});
  render(html`<form @submit=${(/** @type {SubmitEvent} */ event)=>{
    event.preventDefault();
    const form=/** @type {HTMLFormElement} */(event.currentTarget);
    const data=Object.fromEntries(new FormData(form).entries());
    try{
      apply(/** @type {Record<string,string>} */(data));
      close();
    }catch(error){
      const alert=form.querySelector("[role=alert]");
      if(alert)alert.textContent=error instanceof Error?error.message:"Check the fields.";
    }
  }}>
    <h2>${title}</h2>${fields}
    ${shared==null?"":html`<label class="row"><input type="checkbox" name="public" .checked=${shared}>
      Include for scoped services and, after dashboard approval, anonymous visitors</label>`}
    <div role="alert"></div>
    <div class="row"><button class="primary">Apply to draft</button>
      <button type="button" @click=${close}>Cancel</button></div>
  </form>`,dialog);
  dialog.showModal();
}
