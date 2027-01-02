import {sharing} from "./public-sharing.js";
import {rememberLink,consumeLink} from "./explore.js";
import {parseRoute,projectPath,projectLabels} from "./routes.js";
import {publicationDirectory} from "./publication-directory.js";
import { preload } from "./page-query.js";
import { harbour } from "./harbour.js";
import { boards } from "./boards.js";
import { connectNerpa } from "./nerpa.js";
import { canSetUp } from "./setup-progress.js";
import "./setup.css";
import "./nerpa.css";
import "./data.css";
import "./metric-dialog.css";
import {
  html,
  render,
  icons,
  icon,
  heading,
  field,
  select,
  submit,
  table,
  all,
  date,
  projectZone,
  until,
} from "./ui.js";
/** @import {Context,Api,Item} from './ui.js' */
/** @param {Document} doc @param {typeof fetch} request */
export async function start(doc, request) {
  const guide = {open:false};
  const root = /** @type {HTMLElement} */ (doc.getElementById("root"));
  const publicView = new URLSearchParams(location.search).get("view") === "public";
  doc.documentElement.dataset.theme = localStorage.theme === "dark" ? "dark" : "light";
  const toggle = html`<button
    class="theme-switch"
    type="button"
    title="Switch between day and night"
    aria-label="Toggle theme"
    @click=${() => {
      doc.documentElement.dataset.theme = localStorage.theme =
        doc.documentElement.dataset.theme === "dark" ? "light" : "dark";
      window.dispatchEvent(new Event("harbor-theme"));
    }}
  >${icon("sun-moon")}</button>`;
  let csrf = "",
    controller = new AbortController();
  /** @type {Api} */
  async function api(path, method = "GET", body, revision, requestSignal) {
    const response = await request((publicView ? "/public/v2" : "/api/v1") + path, {
      credentials: publicView ? "omit" : "same-origin",
      method,
      signal: requestSignal ? AbortSignal.any([controller.signal,requestSignal]) : controller.signal,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        "content-type": "application/json",
        "X-CSRF": csrf,
        ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw Object.assign(
        new Error(
          data.code === "negative_weight" ? "Weighted averages require non-negative weights. Check the source rows." :
          data.code === "incompatible_grain" ? "A prepared metric needs one non-null value per group. Narrow the period or add a dimension." :
          data.code === "immutable_key" ? "Observation time and row keys cannot change. Create a separate row instead." :
          data.code === "schema_conflict" ? "The dataset changed. Save a copy of your input and reload its schema." :
          data.code === "invalid_field_type" ? "Check the field type and the numeric precision limits." :
          data.code?.replaceAll("_", " ") || data.title || "Request failed",
        ),
        { status: response.status, code:data.code, detail: data.errors?.[0] },
      );
    return data;
  }
  let me;
  const sessionRequest=publicView?null:api("/me");
  sessionRequest?.catch(()=>{});
  const address=()=>location.pathname+location.search+location.hash;
  const initialRoute=address();
  const destination=location.hash&&!location.hash.startsWith("#view=")?"/"+location.hash:location.pathname;
  // A reload resets transient filters. Retain the identity of a saved selection for revalidation.
  const navigation=performance.getEntriesByType("navigation")[0];
  if(history.state?.reloadPeriod&&!history.state.selectionScope?.view&&
    navigation instanceof PerformanceNavigationTiming&&navigation.type==="reload")
    history.replaceState(null,"",location.href);
  let opening=preload(api,location.hash,controller.signal,history.state?.reloadPeriod,false,!publicView);
  let directory=publicView?null:publicationDirectory(api,parseRoute(location.pathname,location.hash,false),controller.signal);
  directory?.catch(()=>{}); // Refresh owns the error if the session and address remain current.
  // Share the existing metadata request across the logo and version on every entry path.
  const version=()=>request("/version",{priority:"low"}).then(r=>r.json()).catch(()=>({tag:""}));
  const metadata=sessionRequest?sessionRequest.then(session=>session.tag?session:version(),version):version();
  const tag=until(metadata.then(data=>data.tag),"");
  const label=metadata.then(({companyName})=>companyName?html`
    <span class="company-brand">
      <bdi title=${companyName}>${companyName}</bdi>
      <span>Metric Harbour</span>
    </span>`:"MetricHarbor");
  const brand = html`<div class="brand">
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="var(--logo)"/>
      <path d="M12 24l3-10h6l3 11-7-2zM12 14h12v2H12z" fill="#ecf7ff"/>
      <path d="M14 13V9l4-3 4 3v4z" fill="#ffb57d"/>
      <path d="M7 27q5-4 11-1t11-1M8 11l3 .5m14 0 3-.5" stroke="#ecf7ff" stroke-width="2.1" stroke-linecap="round"/>
    </svg>
    ${until(label,"MetricHarbor")}
  </div>`;
  try {
    if (publicView) {
      me = { name: "Visitor", publicView: true, portal: false };
    } else {
      const session = await sessionRequest;
      me = { ...session.account, demo: session.demo, sharingAllowed: session.sharingAllowed };
      csrf = session.csrf;
      try{
        const pending=consumeLink(sessionStorage,location.pathname,Date.now());
        if(!location.hash&&pending)history.replaceState(null,"",location.pathname+pending);
      }catch{ /* Sign-in still works when storage is disabled. */ }
    }
  } catch (e) {
    controller.abort();
    render(
      html`<section class="signin">
        ${harbour()}
        <div class="masthead">${brand}<span class="spacer"></span>${toggle}</div>
        <div class="welcome">
          <h1>Project dashboards</h1>
          <p>Sign in to open your workspace.</p>
          <a class="button" @click=${()=>{
            try{rememberLink(sessionStorage,location.pathname,location.hash,Date.now());}
            catch{ /* The original link can be reopened after sign-in. */ }
          }} href=${destination==="/"?"/login":"/login?returnTo="+encodeURIComponent(destination)}>Sign in ${icon("chevron-right")}</a>
          <small>${tag}</small>
        </div>
      </section>`,
      root,
    );
    icons();
    return;
  }
  /** @type {Item} */
  const account = me;
  /** @param {boolean} open */
  function showMenu(open) {
    root.classList.toggle("open", open);
    root.querySelector(".menu")?.setAttribute("aria-expanded", String(open));
  }
  doc.addEventListener("keydown", (event) => {
    if (event.key === "Escape") showMenu(false);
  });
  let lastRoute = address();
  /** @param {string} url */
  function replace(url){
    history.replaceState(history.state,"",url);
    lastRoute=address();
  }
  /** @param {string} url */
  function visit(url){
    if(!mayLeave())return;
    mayLeave=()=>true;
    history.pushState(null,"",url);
    void refresh();
  }
  /** @type {() => boolean} */
  let mayLeave = () => true;
  async function refresh() {
    if (!mayLeave()) {
      if (address() !== lastRoute) history.replaceState(null, "", lastRoute);
      return;
    }
    mayLeave = () => true;
    lastRoute = address();
    const first=!!(opening.size||directory)&&initialRoute===lastRoute;
    const lookup=first?directory:null;
    directory=null;
    const pending=opening;
    opening=new Map();
    if(!first)controller.abort();
    const previous=doc.getElementById("content");
    if(previous)render(html`<p role="status">Loading…</p>`,previous);
    if(!first)controller = new AbortController();
    const { signal } = controller;
    const route=parseRoute(location.pathname,location.hash,publicView);
    /** @param {any} e */
    function error(e) {
      if (signal.aborted) return;
      if (publicView && e.status === 404) {
        render(
          html`<section class="signin">
            ${harbour()}
            <div class="masthead">${brand}<span class="spacer"></span>${toggle}</div>
            <div class="welcome" role="alert">
              <h1>Project unavailable</h1>
              <p>This project is private or the link is no longer valid.</p>
              ${history.state?.detail?html`<button @click=${()=>history.back()}>Back to source</button>`:""}
              <a class="button" href="/">Go to workspace</a>
            </div>
          </section>`,
          root,
        );
        icons();
        return;
      }
      const alert = doc.getElementById("alert") || root;
      render(
        html`<div class="error">
          ${e.status === 412
            ? "Someone else saved a change. Reload to review it."
            : e.message}
          ${e.detail?.row
            ? " · Row " + e.detail.row + (e.detail.field ? " · " + e.detail.field : "")
            : ""} ${history.state?.detail?html`<button @click=${()=>history.back()}>Back to source</button>`:""}
            <button @click=${refresh}>Reload</button>
        </div>`,
        alert,
      );
    }
    try {
      if(publicView&&(!route||route.page!=="overview"||!/^[0-9a-f-]{36}$/i.test(route.pid)))throw {status:404};
      const unavailable=()=>{
        render(html`<section class="panel"><h1>Link unavailable</h1>
          <p>Check the address or choose a project you can access.</p><a href="/">Projects</a></section>`,root);
      };
      if(!route)return unavailable();
      const {page,sub,slug,alias}=route;
      let id=route.id;
      let early=first?pending:preload(api,location.hash,signal,history.state?.reloadPeriod,false,!publicView&&!account.demo);
      const current=lookup||(!publicView&&publicationDirectory(api,route,signal));
      const publication=current&&await current;
      if(signal.aborted)return;
      if(current&&!publication)return unavailable();
      /** @type {Item[]} */
      const projects=publication?[publication.project]:publicView?[await api("/projects/"+route.pid)]:
        await (slug?api("/projects?slug="+slug):all(api,"/projects"));
      if (signal.aborted) return;
      const project = projects.find((p) => slug?p.slug===slug:p.id===route.pid);
      if(!project&&(slug||route.pid&&route.pid!=="admin"))return unavailable();
      const pid=project?.id||route.pid;
      let boardName="";
      if(project&&!publicView){
        if(publication){
          id=publication.id;
          boardName=publication.boardName;
          if(!early.size)early=preload(api,"#"+pid+"/overview/"+id+"/"+sub,signal,history.state?.reloadPeriod,!!alias,!account.demo&&!project.archived);
        }else{
          replace(projectPath(project.slug,[page,id,sub].filter(Boolean).join("/")));
        }
      }else if(!publicView)replace("/"+pid);
      projectZone(project?.zone);
      const role = project?.role;
      const manage = role === "admin" || account.portal,
        edit = ["admin", "editor"].includes(role);
      const nav = publicView ? [] : [
        ["", "folder-open", "Projects"],
        ...(account.portal ? [["admin", "settings", "Portal admin"]] : []),
      ];
      const canReadReports=role&&!project.archived&&!publicView&&!account.demo;
      const reports=page==="overview"&&id==="reports";
      const setup=page==="overview"&&id==="setup";
      const canSetup=canSetUp(role,!!project?.archived,publicView,!!account.demo);
      if(setup&&(!canSetup||(sub&&sub!=="starter")))return unavailable();
      const projectNav = [
        ...(role
          ? [
              ["overview", "layout-dashboard", "Dashboards"],
              ...(canSetup?[["overview/setup","list-checks","Project setup"]]:[]),
              ...(canReadReports?[["overview/reports","file-text","Reports"]]:[]),
              ...(publicView?[]:[["metrics", "chart-no-axes-combined", "Metrics"]]),
            ]
          : []),
        ...(edit ? [["datasets", "database", "Datasets"],["deliveries","folder-open","Imports and migration"],["health","history","Project health"]] : []),
        ...(manage ? [["members", "users", "Members"],["settings", "settings", "Project settings"]] : []),
        ...(role === "admin"
          ? [
              ["integrations", "plug", "Integrations"],
                ["backups", "database", "Backups"],
              ["audit", "history", "Audit log"],
            ]
          : []),
      ];
      const section = setup ? "overview/setup" : reports ? "overview/reports" : page === "design" ? "overview" : page;
      /** @param {string[][]} list @param {string} prefix */
      const links = (list, prefix) =>
        list.map(
          ([path, symbol, label]) =>
            html`<a
              href="${prefix==="#"||!project?"/"+path:publicView?prefix+path:projectPath(project.slug,path)}"
              aria-current=${(prefix === "#" ? pid : section) === path ? "page" : "false"}
              >${icon(symbol)}${label}</a
            >`,
        );
      render(
        html`<aside id="navigation">
            ${brand}
            <nav>
              ${links(nav, "#")}${project
                ? html`<small>${project.name}</small>${links(
                      projectNav,
                      "#" + pid + "/",
                    )}`
                : ""}
            </nav>
            <div class="quay">${harbour(true)}</div>
            <footer>
              <span>${tag}</span>${toggle}
              ${account.demo || publicView
                ? ""
                : html`<button
                    aria-label="Sign out"
                    @click=${async () => {
                      if (!mayLeave()) return;
                      mayLeave = () => true;
                      await api("/logout", "POST");
                      for(const key of Object.keys(sessionStorage))
                        if(key.startsWith("draft/"+account.id+"/"))sessionStorage.removeItem(key);
                      location.href = "/";
                    }}
                  >
                    ${icon("log-out")}
                  </button>`}
            </footer>
          </aside>
          <div class="scrim" @click=${() => showMenu(false)}></div>
          <article>
            <header>
              <button
                class="menu"
                aria-label="Menu"
                aria-controls="navigation"
                aria-expanded="false"
                @click=${() => showMenu(!root.classList.contains("open"))}
              >
                ${icon("menu")}
              </button>
              <a href="/">Workspace</a>${icon("chevron-right")}<b
                >${project?.name || "Projects"}</b
              ><span class="spacer"></span
              ><small>${role || (account.portal ? "Portal admin" : "")}</small
              ><strong>${account.name}</strong>
              ${publicView ? "" : html`<div id="nerpa-slot"></div>`}
            </header>
            <div id="alert" role="alert"></div>
            <section id="content"></section>
          </article>`,
        root,
      );
      showMenu(false);
      const content = /** @type {HTMLElement} */ (
        doc.getElementById("content")
      );
      render(html`<p>Loading…</p>`, content);
      /** @type {Context} */
      const ctx = {
        page,
        id,
        sub,
        boardName,
        namedPage:!!alias,
        replace,
        signal,
        me: account,
        project: project || {},
      refresh,
      guard: check => { if (!signal.aborted) mayLeave = check; },
        go: (path) => {
          if(!project)return;
          visit(publicView?"#"+pid+"/"+path:projectPath(project.slug,path));
        },
        api: (path, ...args) => {
          const pending=early.get(path);
          if(pending&&(!args.length||args[0]==="GET")){
            early.delete(path);
            const view=args[3];
            if(view?.aborted)pending.cancel();
            else view?.addEventListener("abort",pending.cancel,{once:true});
            return pending;
          }
          return api((project ? "/projects/" + pid : "") + path, ...args);
        },
        error,
        show: (body) => {
          if (!signal.aborted) {
            render(body, content);
            icons();
          }
        },
        run: (fn) => {
          render("", /** @type {HTMLElement} */ (doc.getElementById("alert")));
          fn().catch(error);
        },
      };
      if (!publicView) connectNerpa(doc, ctx, guide, project ? projectNav.map(([path])=>path) : [],
        !project && pid === "admin" && account.portal);
      if (!project) {
        const admin = pid === "admin" && account.portal;
        const users = admin ? await all(api, "/users") : [];
        const directory=projectLabels(projects);
        const search = () => {
          const q =
            /** @type {HTMLInputElement} */ (
              doc.getElementById("search")
            )?.value.toLowerCase() || "";
          ctx.show(
            html`${heading(
                admin ? "Portal administration" : "Projects",
                account.portal && !admin
                  ? html`<a class="button" href="/admin"
                      >${icon("plus")} New project</a
                    >`
                  : "",
              )}
          ${!admin && account.id && !account.demo?
            html`<button @click=${()=>ctx.run(async()=> (await import("./portfolio.js")).portfolio(ctx))}>Project portfolio</button>`:""}
          ${!admin && !account.demo && projects.some(p=>!p.archived&&["admin","editor"].includes(p.role))?
            html`<button @click=${()=>ctx.run(async()=> (await import("./operations.js")).operations(ctx))}>Operations</button>`:""}
          ${!admin && account.id && !account.demo ? html`<details class="panel">
            <summary>My account ID</summary>
            <p>Share this ID with a project administrator to request membership.</p>
            <code>${account.id}</code>
          </details>` : ""}
              ${admin
                ? html`<form
                    class="panel row"
                    @submit=${submit(ctx, async (d) => {
                      const p = await api("/projects", "POST", d);
                      visit(projectPath(p.slug,"members"));
                    })}
                  >
                    ${field("Project name", "name")}${field(
                      "Address",
                      "slug",
                    )}${select(
                      "First administrator",
                      "admin",
                      users
                        .filter((u) => !u.blocked)
                        .map((u) => [u.id, u.name + " · " + u.id.slice(0, 8)]),
                      account.id,
                    )}
                    <button class="primary">Create project</button>
                  </form>`
                : ""}
              <input
                id="search"
                placeholder="Search projects"
                aria-label="Search projects"
                @input=${search}
              />
              ${projects.length
                ? table(
                    [
                      "Project",
                      "Your role",
                      "Administrators",
                      "Last upload",
                      "Status",
                      "",
                    ],
                    directory
                      .filter((p) => p.name.toLowerCase().includes(q)||p.slug.includes(q))
                      .map((p) => [
                        html`<a
                          href=${projectPath(p.slug,p.role?p.landing?"overview/"+p.landing:"":"members")}
                          >${p.name}</a
                        >`,
                        p.role || "Unassigned",
                        p.admins.join(", "),
                        date(p.lastImportedAt),
                        p.archived ? "Archived" : p.anonymousViewer ? "Public viewer" : "Active",
                        admin
                          ? html`<div class="row"><a class="button" href=${projectPath(p.slug,"settings")}>Edit</a><button
                              @click=${() =>
                                ctx.run(async () => {
                                  if (
                                    confirm(
                                      (p.archived ? "Restore " : "Archive ") +
                                        p.name +
                                        "?",
                                    )
                                  ) {
                                    await api(
                                      "/projects/" +
                                        p.id +
                                        (p.archived ? "/restore" : "/archive"),
                                      "POST",
                                      undefined,
                                      p.revision,
                                    );
                                    refresh();
                                  }
                                })}
                            >
                              ${p.archived ? "Restore" : "Archive"}
                            </button></div>`
                          : "",
                      ]),
                  )
                : html`<p class="empty">
                    No projects yet.
                    ${account.portal
                      ? "Create your first project."
                      : "Ask a project administrator for access."}
                  </p>`}
              ${admin
                ? html`<h2>Accounts</h2>
                    ${table(
                      ["User", "Account ID", ""],
                      users.map((u) => [
                        u.name,
                        u.id,
                        u.portal
                          ? "Portal administrator"
                          : html`<button
                              @click=${() =>
                                ctx.run(async () => {
                                  if (confirm("Change account access?")) {
                                    await api(
                                      "/users/" + u.id,
                                      "PATCH",
                                      { blocked: !u.blocked },
                                      u.revision,
                                    );
                                    refresh();
                                  }
                                })}
                            >
                              ${u.blocked ? "Unblock" : "Block"}
                            </button>`,
                      ]),
                    )}`
                : ""}`,
          );
        };
        search();
        return;
      }
      if(setup){
        const {projectSetup,starterDashboard}=await import("./workspace.js");
        if(!signal.aborted)await (sub==="starter"?starterDashboard:projectSetup)(ctx);
        return;
      }
      if(reports){
        if(!canReadReports)return unavailable();
        const {library}=await import("./report-library.js");
        if(!signal.aborted)await library(ctx);
        return;
      }
      if ((page === "backups" && role === "admin") || (page === "settings" && manage) ||
          (page === "integrations" && role === "admin") || page === "metrics" ||
          ((page === "health" || page === "deliveries" || page === "datasets") && edit)) {
        const tools = await import("./workspace.js");
        if (!signal.aborted) await tools[page](ctx);
        return;
      }
      if (page === "members" && manage) {
      const users = await all(account.portal ? api : ctx.api, "/users"),
          members = await all(ctx.api, "/members");
        ctx.show(
          html`${heading("Members")}
        ${role === "admin" && !project.archived ? html`
          ${account.portal ? "" : html`<form class="row panel" @submit=${submit(ctx, async d => {
            const [user] = await ctx.api("/users?id=" + encodeURIComponent(d.invitee.trim()));
            if (!user) throw Error("No active account found. Check the ID in Projects → My account ID.");
            if (!confirm("Assign " + d.role + " to " + user.name + " (" + user.id + ")?")) return;
            await ctx.api("/members/" + user.id, "PUT", { role: d.role }, project.revision);
            refresh();
          })}>
          ${field("Account ID", "invitee")}
          ${select("New role", "role", ["viewer", "editor", "admin"])}
          <button>Add by ID</button></form>`}
          <form
              class="panel row"
              @submit=${submit(ctx, async (d) => {
                await ctx.api(
                  "/members/" + d.user,
                  "PUT",
                  { role: d.role },
                  project.revision,
                );
                refresh();
              })}
            >
              ${select(
                "Account",
                "user",
                users
                  .filter((u) => !u.blocked)
                  .map((u) => [u.id, u.name + " · " + u.id.slice(0, 8)]),
              )}${select("Role", "role", ["viewer", "editor", "admin"])}<button
                class="primary"
              >
                Assign role
              </button>
            </form>` : ""}
            ${table(
              ["User", "Role", ""],
              members.map((m) => [
                users.find((u) => u.id === m.userId)?.name,
                m.role,
                role !== "admin" || project.archived ? "" : m.role === "admin" &&
                members.filter((m) => m.role === "admin").length === 1
                  ? "Last administrator"
                  : html`<button
                      @click=${() =>
                        ctx.run(async () => {
                          await ctx.api(
                            "/members/" + m.userId,
                            "DELETE",
                            undefined,
                            project.revision,
                          );
                          refresh();
                        })}
                    >
                      Remove
                    </button>`,
              ]),
            )}
            ${project.archived || (!project.anonymousViewer && (role !== "admin" || !account.sharingAllowed))
                ? "" : await sharing(ctx)}
            ${account.portal && !project.archived ? html`<details class="panel">
              <summary>Transfer administration</summary>
              <p>Replace an administrator with another active account. The outgoing account loses membership.</p>
              <form class="row" @submit=${submit(ctx, async d => {
                if (d.outgoing === d.replacement) throw Error("Choose a different replacement.");
                if (!confirm("Transfer administration of " + project.name + "?")) return;
                await ctx.api("/administrators/" + d.outgoing + "/transfer/" + d.replacement, "POST", undefined, project.revision);
                refresh();
              })}>
                ${select("Outgoing administrator","outgoing",members.filter(m => m.role === "admin")
                    .map(m => [m.userId, users.find(u => u.id === m.userId)?.name + " · " + m.userId.slice(0,8)]))}
                ${select("Replacement","replacement",users.filter(u => !u.blocked && u.id !== account.id)
                    .map(u => [u.id, u.name + " · " + u.id.slice(0,8)]))}
                <button>Transfer</button>
              </form></details>` : ""}`,
        );
        return;
      }
      if (page === "audit" && role === "admin") {
      let cursor = 0, ticket = 0, query = "", from = "", to = "";
      const size = 25;
      async function log() {
        const generation = ++ticket;
        /** @type {Item[]} */
        const entries = await ctx.api("/audit?" + new URLSearchParams({
          cursor:String(cursor), limit:String(size), search:query,
          ...(from ? { from } : {}), ...(to ? { to } : {}),
        }));
        if (generation !== ticket) return;
        ctx.show(html`${heading("Audit log")}
          <form class="row" @submit=${submit(ctx, async d=>{
            query=d.q; from=d.from; to=d.to; cursor=0; await log();
          })}>
          <input id="log" name="q" .value=${query} aria-label="Search audit log" placeholder="Actions, IDs or results">
          ${field("From (UTC)", "from", from, "date", false)}
          ${field("Until (exclusive, UTC)", "to", to, "date", false)}
            <button>Search</button>
          </form>
          ${table(["Time", "Actor", "Channel", "Action", "Object", "Result"],
            entries.map(e=>[date(e.at), e.actor, e.channel, e.action, e.resource, e.result]))}
          <button ?disabled=${!cursor} @click=${()=>ctx.run(()=>{cursor-=size;return log();})}>Previous</button>
          <button ?disabled=${entries.length<size} @click=${()=>ctx.run(()=>{cursor+=size;return log();})}>Next</button>`);
      }
      await log();
        return;
      }
      await boards(ctx);
    } catch (e) {
      error(e);
    }
  }

  // Keep normal browser behavior for downloads, external links and opening a new tab.
  doc.addEventListener("click",event=>{
    if(publicView||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target instanceof Element?event.target.closest("a"):null;
    if(!(link instanceof HTMLAnchorElement)||link.target||link.hasAttribute("download")||
      link.origin!==location.origin||link.search||link.pathname==="/login")return;
    event.preventDefault();
    visit(link.pathname+link.hash);
  });
  window.addEventListener("popstate",refresh);
  await refresh();
}
