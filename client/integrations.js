import {
  html,
  field,
  select,
  submit,
  table,
  heading,
  all,
  date,
} from "./ui.js";
import {accessGuide} from "./access-guide.js";
/** @import {Context} from './ui.js' */
/** @param {Context} ctx */
export async function integrations(ctx) {
  const { api, show, refresh, run } = ctx;
  const sets = await all(api, "/datasets"),
    grants = await all(api, "/integrations"),
    accounts = await all(api, "/users");
  show(
    html`${heading("Integrations",ctx.project.archived?"":html`<button class="check-access"
      @click=${()=>run(()=>accessGuide(ctx))}>Check service access</button>`)}
      ${ctx.project.archived ? html`<p>Archived project · Access is read-only.</p>` : html`<p>
        Create a separate service identity at your provider for each connection.
        Set its kind claim to service.
      </p>
      <form
        class="panel"
        @submit=${submit(ctx, async (d, f) => {
          await api("/integrations", "POST", {
            subject: d.subject,
            profile: d.profile,
            expires: new Date(d.expires).toISOString(),
            datasets: new FormData(f).getAll("dataset"),
          });
          refresh();
        })}
      >
        <div class="row">
          ${field("Subject", "subject")}${select("Profile", "profile", [
            ["viewer", "Viewer"],
            ["writer", "Data writer"],
            ["monitor", "Quality monitor"],
            ["author", "Dashboard author"],
          ])}
          ${field("Expires (local time)", "expires", "", "datetime-local")}
        </div>
        <p>Quality monitor receives delivery events for selected datasets. It cannot read observations,
          dashboards, assignments or private notes.</p>
        <p>Dashboard author can discover published metrics on selected datasets and propose new dashboards
          through <code>/mcp/author</code>. Only editors and administrators can preview readings and
          accept a proposal. Publication is a separate step.</p>
        <h2>Allowed datasets</h2>
        <div class="row">
          ${sets
            .filter((s) => !s.archived)
            .map(
              (s) =>
                html`<label
                  >${s.name}<input type="checkbox" name="dataset" value=${s.id}
                /></label>`,
            )} <button class="primary">Grant access</button>
        </div>
      </form>`}
      ${table(
        ["Subject", "Profile", "Datasets", "Issued by", "Expires", "Last used", "Status"],
        grants.map((g) => [
          g.subject,
          g.profile,
          sets
            .filter((s) => g.datasets.includes(s.id))
            .map((s) => s.name)
            .join(", "),
          html`<code title=${g.author}>${accounts.find(a=>a.id===g.author)?.name || g.author?.slice(0,8)}</code>`,
          date(g.expires),
          date(g.lastUsed),
          g.revoked
            ? "Revoked"
            : ctx.project.archived ? "Inactive" : html`${Date.parse(g.expires) <= Date.now() ? "Expired · " : ""}<button
                @click=${() =>
                  run(async () => {
                    if (confirm("Revoke access for " + g.subject + "?")) {
                      await api(
                        "/integrations/" + g.id + "/revoke",
                        "POST",
                        undefined,
                        g.revision,
                      );
                      refresh();
                    }
                  })}
              >
                Revoke
              </button>`,
        ]),
      )}`,
  );
}
