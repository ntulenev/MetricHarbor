import {commissioning} from "./commissioning.js";
import {html,heading} from "./ui.js";
import {projectPath} from "./routes.js";
import {setupProgress} from "./setup-progress.js";

/** Only this opt-in page requests setup data. No progress flags are stored in the browser.
 * @param {import("./ui.js").Context} ctx */
export async function projectSetup(ctx){
  const {signal,project,api,show} = ctx;
  /** @param {string} path */
  const read = path=>api(path,"GET",undefined,undefined,signal);
  const [health,metrics,drafts,publications] = await Promise.all([
    read("/workspace/health"),read("/metrics?limit=1"),read("/dashboards?draft=true&limit=1"),
    read("/dashboards/names?limit=1")
  ]);
  if (signal.aborted) return;
  const {tasks,completed,next} = setupProgress({
    admin:project.role==="admin",datasets:health.datasets,metric:metrics.length>0,
    draft:drafts[0]?.id,published:publications.length>0
  });
  const href = (/** @type {string} */ path)=>projectPath(project.slug,path);
  show(html`${heading("Project setup",html`<button type="button" @click=${ctx.refresh}>Refresh progress</button>`)}
    ${project.role==="admin"?html`<button @click=${()=>ctx.run(async()=>{
      const {standards}=await import("./standards.js");
      await standards(ctx);
    })}>Project standards</button>`:""}
    <div class="setup-layout">
      <section class="panel setup-progress" aria-labelledby="setup-summary">
        <img src="/nerpa.webp" width="82" height="82" alt="">
        <div>
          <h2 id="setup-summary">${next ? "Your first dashboard" : "First dashboard published"}</h2>
          <p>${completed} of ${tasks.length} steps complete</p>
          <progress aria-label="Project setup progress" value=${completed} max=${tasks.length}></progress>
          <p>${next ? "Continue with your team. These checks cover the whole project." :
            "Check a published metric against your source data. Automated delivery has its own checklist."}</p>
          <a href=${href("overview")}>Return to dashboards</a>
          ${project.role==="admin"?html`<p>Optional · <a href=${href("integrations")}>Check API and MCP access</a></p>`:""}
        </div>
      </section>
      <ol class="setup-steps" aria-label="Setup steps">
        ${tasks.map((task,index)=>html`<li class="setup-step" ?data-next=${task===next} ?data-done=${task.done}>
          <div class="setup-index" aria-hidden="true">${task.done ? "✓" : index+1}</div>
          <div>
            <small>${task.done ? "Complete" : task===next ? task.path ? "Next step" : "Administrator needed" : "To do"}</small>
            <h2>${task.title}</h2>
            <p>${task.detail}</p>
          </div>
          ${task.path ? html`<a class=${task===next ? "button" : ""} href=${href(task.path)}>${task.action}</a>` : ""}
        </li>`)}
      </ol>
    </div>${await commissioning(ctx,health.datasets,health.owners)}`);
}
