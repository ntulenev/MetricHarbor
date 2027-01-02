import {sparkPath} from "./time-analysis.js";
import {emptyMessage} from "./widget-scope.js";
import {reportTypes,isAdvanced,pairSeries,toggleSeries} from "./advanced-series.js";
import {chooseGroups} from "./group-picker.js";
import {rankControls,changeCell} from "./ranking.js";
import {highlightKey} from "./explore.js";
import {detailButton,selection} from "./details.js";
import {eventBands,eventCaption,eventSpans,periodEvents} from "./event-range.js";
import {reader} from "./chart-reader.js";
import {explain} from "./views.js";
import { timeline } from "./timeline.js";
import { chartData, calendarRows, format, canLabelLines, recordParts, groupLabel, periodLabel } from "./series.js";
import { isolatedPoint, paletteFor } from "./chart-style.js";
import { html, render, table, date } from "./ui.js";
import {rateLabel} from "./rates.js";
import {comparison} from "./period-comparison.js";
import {targetLabel,verdict,pointGoal} from "./goals.js";
/** @import {Item,Context} from './ui.js' */
/** @type {Intl.NumberFormat|undefined} */
let compactTick;
/** @type {Intl.Collator|undefined} */
let readingOrder;
/** @param {Item[]} notes */
const eventList=notes=>html`<details class="chart-events"><summary>Chart events (${notes.length})</summary>
  ${notes.map(note=>html`<p><b>${eventCaption(note)}</b><br>${note.text}</p>`)}
</details>`;

/** @type {Map<string,Intl.DateTimeFormat>} */
const calendars=new Map();
/** @param {Item} data */
function dateLabels(data){
  const key=data.interval+"-"+(data.from.slice(0,4)!==data.to.slice(0,4));
  let calendar=calendars.get(key);
  if(!calendar){
    calendar=new Intl.DateTimeFormat("en",{
      month: "short", day: data.interval === "month" ? undefined : "numeric", timeZone: "UTC",
      year: data.interval === "month" || data.from.slice(0,4) !== data.to.slice(0,4) ? "numeric" : undefined,
    });
    calendars.set(key,calendar);
  }
  return calendar;
}
// Keep differing suffixes visible when related categories share a long prefix.
/** @param {string[]} labels @param {number} width */
function categoryTicks(labels, width) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return labels;
  context.font = "12px system-ui";
  const room = width - 5;
  const ticks=labels.map(label => {
    if (context.measureText(label).width <= room) return label;
    const chars = Array.from(label);
    let count = Math.min(chars.length - 1, Math.floor(width / 5));
    while (count > 0) {
      const leading = Math.ceil(count / 2);
      const short = chars.slice(0, leading).join("") + "…" +
        chars.slice(chars.length - (count - leading)).join("");
      if (context.measureText(short).width <= room) return short;
      count--;
    }
    return "…";
  });
  // Differing text can also be in the middle. Preserve a unique index and show the full key.
  if(new Set(ticks).size!==ticks.length)return labels.map((_,i)=>"#"+(i+1));
  return ticks;
}

// Share the style read and contrast checks across siblings in one render pass.
/** @type {Map<string,string[]>} */
const palettes=new Map();
/** @param {Item} widget */
function chartPalette(widget) {
  const first=widget.type==="bar"||widget.type==="stackedBar"?"--chart-bar":"--chart-line";
  const style=document.documentElement.dataset.theme+"/"+first+"/"+(widget.color||"");
  const existing=palettes.get(style);
  if(existing)return existing;
  const theme=getComputedStyle(document.documentElement);
  const colors=[first,"--chart-coral","--chart-violet","--chart-gold","--chart-line","--chart-bar","--chart-teal"];
  const values=paletteFor(theme.getPropertyValue("--panel").trim(),
    [widget.color||"",...colors.map(key=>theme.getPropertyValue(key).trim())]);
  if(!palettes.size)queueMicrotask(()=>palettes.clear());
  palettes.set(style,values);
  return values;
}

/** @param {Item} widget */
export function widgetColor(widget) { return chartPalette(widget)[0]; }

/** @param {HTMLElement} target @param {Item} w @param {Item} m @param {Context} ctx @param {Item} period @param {Item|null} draft @param {number} revision @param {AbortSignal} signal @param {()=>void} publicationChanged @param {Item[]} metrics @param {Promise<Item|null>|null} combined */
export async function fill(target, w, m, ctx, period, draft, revision, signal, publicationChanged, metrics, combined, receivedData=()=>{}, captured=false) {
  try {
    render(html`<p>Loading…</p>`, target);
    const page=combined?await combined:null;
    if(signal.aborted)return;
    if(page?.changed){
      target.dataset.degraded="true";
      render(html`<p role="alert">Data changed while loading.
        <button @click=${ctx.refresh}>Refresh dashboard</button></p>`,target);
      return;
    }
    if(page?.failure)throw page.failure;
    if(page?.[w.id]?.failure)throw page[w.id].failure;
    let data=page?.[w.id];
    if(data==null){
      if(captured)throw Error("Reading unavailable in this edition.");
      const filters = Object.entries(period).filter(
        ([k, v]) => v && k.startsWith("filter."),
      );
      const params = new URLSearchParams({
        from: w.from || period.from,
        to: w.to || period.to,
        version: String(w.metricVersion),
        interval: w.interval,
      });
      if (w.groupBy) params.set("groupBy", w.groupBy);
      /** @param {string} id */
      const key = (id) =>
        m.schema.fields.find((/** @type {Item} */ f) => f.id === id)?.key;
      for (const [k, v] of filters)
        for(const field of [w.filterField,...(w.filters||[])])
          if (k === "filter." + field && key(field))
            for(const value of Array.isArray(v)?v:[v])params.append("filter."+key(field),value);
      if (!draft) params.set("publication", String(revision));
      const path = "/dashboards/" + ctx.id + "/widgets/" + w.id + (draft ? "/preview" : "/data");
      data = await ctx.api(path + "?" + params, draft ? "POST" : "GET",
        draft || undefined, draft ? revision : undefined, signal);
    }
    if (signal.aborted) return;
    /** @type {Item[]} */
    const points = data.points;
    const right=w.rightAxis&&page?.[w.rightAxis.id];
    const other=right&&metrics.find(item=>item.id===w.rightAxis.metricId&&item.version===w.rightAxis.metricVersion);
    if(right?.failure)throw right.failure;
    if(w.type==="dualAxis"&&(!right||!other))throw Error("Right axis unavailable. Reload the dashboard.");
    const pair=right?pairSeries(data,right,m,other):undefined;
    // Keep old rate publications readable without implying a shared population.
    const separateRates=w.type==="shareBar"&&m.aggregation==="ratioOfSums";
    if(separateRates)w={...w,type:"bar"};
    const numeric=points.some(p=>p.value!=null)||right?.points.some((/** @type {Item} */ p)=>p.value!=null);
    receivedData();
    // Let every subscriber to this response record arrival before rendering any plot.
    await Promise.resolve();
    if(signal.aborted)return;
    /** @param {Item|undefined} point */
    const detail=point=>{
      if(captured)return "";
      const original=detailButton(ctx,w,m,data,point,signal);
      if(!ctx.explore||!point||w.interval==="hour"||w.type==="quarterBar"||w.type==="kpi")return original;
      const range=selection(data,point,m,w);
      const apply=range&&ctx.explore(w,m,point,range);
      if(!apply)return original;
      return html`<span class="point-actions">${original}<button class="open-detail"
        @click=${()=>{if(!signal.aborted)apply();}}>Filter page</button></span>`;
    };
    const linked=(!draft&&(w.detail||w.record))||(ctx.me.preview&&w.record)||
      (!!ctx.explore&&w.interval!=="hour"&&w.type!=="quarterBar"&&w.type!=="kpi"&&
        (w.groupBy||!w.from&&w.interval!=="total"&&!w.wholeMonths));
    const pageSize=100;
    /** @type {ReturnType<typeof calendarRows>|undefined} */
    let calendarPage;
    let includeGaps=reportTypes.includes(w.type)||isAdvanced(w.type);
    let order="",descending=false;
    /** @param {Item} point @param {string} key */
    function sortKey(point,key){
      if(key==="value")return point.value;
      if(key==="date")return point.date;
      if(!w.columns)return groupLabel(point.group);
      return recordParts(point.group,w.columns.length)[Number(key)];
    }
    const ranking=w.ranking&&points.length?rankControls(w.ranking,points,()=>{
      const slot=target.querySelector(".table-values");
      if(slot)values(/** @type {HTMLElement} */(slot));
    }):null;
    /** @param {HTMLElement} slot @param {number} [start] */
    function values(slot,start=0) {
      const rows=ranking?ranking.visible():!order?points:[...points].sort((a,b)=>{
        const x=sortKey(a,order),y=sortKey(b,order);
        if(x==null||y==null)return Number(x==null)-Number(y==null);
        const result=order==="value"?x-y:(readingOrder??=new Intl.Collator(undefined,{numeric:true})).compare(x,y);
        return result*(descending?-1:1);
      });
      /** @param {string} name @param {string} key @returns {any} */
      function heading(name,key){
        if(w.type!=="table"||ranking)return name;
        return html`<button class="sort-reading" @click=${()=>{
          descending=order===key?!descending:key==="value";order=key;values(slot);
        }}>${name} ${order===key?descending?"↓":"↑":"↕"}</button>`;
      }
      /** @type {string[]} */
      const labels=w.columns||["Group"];
      if(chart&&!pair&&data.interval!=="total"&&!calendarPage){
        // Keep the original table available when an oversized plot falls back to raw values.
        try{calendarPage=calendarRows(data,w);}catch{calendarPage=undefined;}
      }
      const sparse=calendarPage&&calendarPage.length>rows.length;
      const visible=calendarPage&&sparse&&includeGaps?calendarPage:rows;
      const total=pair?.labels.length??visible.length;
      const end=Math.min(start+pageSize,total);
      const subset=visible.slice(start,end);
      const actions=linked&&!pair?subset.map(point=>point.gap?"":detail(point)):[];
      const showActions=actions.some(Boolean);
      const rates=!!points[0]?.rate;
      render(html`${ranking?.controls()}
        ${sparse?html`<label class="row"><input type="checkbox" .checked=${includeGaps}
          @change=${()=>{includeGaps=!includeGaps;values(slot);}}> Include missing periods</label>`:""}
        ${total>pageSize?html`
        <div class="row table-navigation">
          <button ?disabled=${!start} @click=${()=>values(slot,0)}>First</button>
          <button ?disabled=${!start} @click=${()=>values(slot,start-pageSize)}>Previous</button>
          <span aria-live="polite">${start+1}–${end} of ${total}</span>
          <button ?disabled=${end===total} @click=${()=>values(slot,end)}>Next</button>
          <button ?disabled=${end===total}
            @click=${()=>values(slot,Math.floor((total-1)/pageSize)*pageSize)}>Last</button>
        </div>`:""}
        ${pair?table(["Period",...pair.series.map(s=>s.name)],pair.labels.slice(start,end).map(label=>
          [periodLabel(label,data),...pair.series.map(s=>{
            const point=s.byDate.get(label);
            return format(point?.exactValue??point?.value??null,s.data.precision)+(point?.missingSummand?" · Partial sum":"");
          })])):table([ranking?"Rank":heading("Period","date"),
          ...labels.map((title,i)=>heading(title,String(i))),heading(data.unit,"value"),...(ranking?["Previous","Change"]:[]),...(data.goal?["Target","Status","Actual − target"]:[]),
          ...(rates?["Paired inputs"]:[]),...(showActions?["Explore"]:[])], subset.map((p,i) => [
          ranking?start+i+1:periodLabel(p.date,data),
          ...(w.columns?recordParts(p.group,w.columns.length):[w.groupBy ? p.gap?p.name:groupLabel(p.group) : "All"]),
          p.gap?"No observation":format(p.exactValue ?? p.value, data.precision)+(p.missingSummand?" · Partial sum":""),
          ...(ranking?[format(p.previous?.exactValue,data.precision),
            changeCell(p,data.precision,w.ranking.highlight)]:[]),
          ...(data.goal?pointGoal(data.goal,p.exactValue,data.unit,p.missingSummand):[]),...(rates?[p.rate?rateLabel(p.rate):"—"]:[]),...(showActions?[actions[i]]:[])
        ]))}`,slot);
    }
    const enhanced=isAdvanced(w.type)||reportTypes.includes(w.type);
    const chart = enhanced||["line", "bar"].includes(w.type);
    render(
      html`${w.incidents?.map((/** @type {Item} */m)=>html`<span class="incident-count">
          ${m.severity} alert · since ${m.day} · all groups</span>`)}
        ${points.some(p=>p.missingSummand)||right?.points.some((/** @type {Item} */ p)=>p.missingSummand)?
          html`<strong class="partial-reading">Partial sum · missing numeric values</strong>`:""}
        ${separateRates?html`<small>Showing grouped bars. Independent rates have separate denominators.</small>`:""}
        ${!points.length&&!right?.points.length
          ? html`<p>
              ${emptyMessage(data,w)}
            </p>`
          : chart
            ? html`${enhanced?html`<div class="advanced-chart"></div>`:html`<div class="chart-range" role="group" aria-label="Visible range" hidden></div>
                <div class="category-index" hidden></div>
                ${w.annotations?.length?html`<div class="event-index" hidden></div>`:""}
          <div class="chart-key" role="group" aria-label="Series" hidden></div>
                <div class="plot" role="group" tabindex="0"
                  aria-label=${w.title+" ("+data.unit+"). Arrow keys to inspect, Home or End to jump, Escape to close."+(linked?" Press Enter to choose details.":"")}></div>
                <output class="chart-reading" aria-live="polite" hidden></output>`}
                <details @toggle=${(/** @type {Event} */ event) => {
                  const panel = /** @type {HTMLDetailsElement} */ (event.currentTarget);
                  const slot = panel.querySelector(".values");
                  if (!slot || signal.aborted) return;
            if (panel.open) values(/** @type {HTMLElement} */(slot));
            else render(null, /** @type {HTMLElement} */(slot));
                }}>
                  <summary>View values</summary>
                  <div class="values"></div>
                </details>`
            : w.type === "kpi"
              ? html`<div class="kpi" title=${String(points[0].exactValue??points[0].value??"No value")+" "+data.unit}>
                  ${format(points[0].exactValue ?? points[0].value, data.precision)}
                  <span>${data.unit}</span>${detail(points[0])}
                </div>`
              : html`<div class="table-values"></div>`}
        ${!numeric&&!chart&&points.length&&w.emptyDisplay?html`<small>${emptyMessage(data,w)}</small>`:""}
        ${data.goal?html`<div class="goal-line">
          ${chart?html`<i class="goal-sample" aria-hidden="true"></i>`:""}
          ${w.type==="kpi"&&points.some(p=>p.missingSummand)?html`<strong>Undetermined</strong>`:
            w.type!=="kpi"||data.goalMet==null?"":html`<strong class=${data.goalMet?"met":"missed"}>
            <span aria-hidden="true">${data.goalMet?"✓":"!"}</span> ${verdict(data.goalMet)}</strong>`}
          <span>${targetLabel(data.goal,data.unit)}</span></div>`:""}
        ${w.type==="kpi"&&points[0]?.rate?html`<div class="goal-line">${rateLabel(points[0].rate)}</div>`:""}
        ${comparison(data)}
        ${data.sparkline?trend(data.sparkline):""}
        ${w.caption?html`<div class="reading-caption">${w.caption}</div>`:""}
        <small class=${data.stale?"delivery stale":"delivery"}
          >${right?"Left · ":""}${data.stale ? "Stale · " : ""}Last delivery ${date(data.lastImportedAt)}${data.lastChangedAt && data.lastChangedAt !== data.lastImportedAt ? " · Edited " + date(data.lastChangedAt) : ""} ·
          v${data.version} ${chart&&!enhanced?html`<button class="series-options" hidden>Series</button>
              <dialog class="series-dialog" aria-label="Visible series"></dialog>`:""} ${captured?"":explain(ctx,w,m,data,revision,metrics)}</small>
        ${right?html`<small>Right · ${right.stale?"Stale · ":""}Last delivery ${date(right.lastImportedAt)}
          · v${right.version} ${explain(ctx,{...w,...w.rightAxis,title:w.title+" · Right axis"},other,right,revision,metrics)}</small>`:""}`,
      target,
    );
    const slot = /** @type {HTMLElement|null} */ (target.querySelector(".table-values"));
    if(slot)values(slot);
    const node = /** @type {HTMLElement|null} */ (
      target.querySelector(".plot")
    );
    if(chart&&w.annotations?.length&&!numeric){
      const notes=periodEvents(w.annotations,data,[...new Set(points.map(p=>groupLabel(p.group)))]);
      if(notes.length){
        const list=document.createElement("div");
        render(eventList(notes),list);
        target.prepend(list);
      }
    }
    const stage=/** @type {HTMLElement|null} */(target.querySelector(".advanced-chart"));
    if(stage&&numeric&&reportTypes.includes(w.type)){
      const {reportPlot}=await import("./report-plot.js");
      if(signal.aborted)return;
      reportPlot(stage,w,m,data,chartPalette(w),detail,signal);
      if(ctx.explore&&w.type!=="ring"&&w.type!=="quarterBar")
        linkReport(stage,ctx.signal,signal,highlightKey(data,m,w));
      return;
    }
    if(stage&&numeric){
      const {advanced}=await import("./advanced.js");
      if(!signal.aborted)advanced(stage,w,m,data,()=>chartPalette(w),signal,detail,pair);
      return;
    }
    if(stage)stage.textContent=emptyMessage(data,w);
    if (!node) return;
    if(points.every(p=>p.value==null)){
      node.replaceWith(Object.assign(document.createElement("p"),{
        textContent:emptyMessage(data,w)
      }));
      return;
    }
    const model = (() => {
      try { return chartData(data,w); }
      catch(error) {
        node.removeAttribute("tabindex");
        target.dataset.degraded="true";
        node.textContent="Chart range too large. Shorten the range or select a coarser interval. All returned values are below.";
        return null;
      }
    })();
    if(!model)return;
    const { labels:allLabels, series: groups } = model;
    const whole=data.precision===0&&points.every(p=>p.value==null||Number.isInteger(p.value));
    const eventIndex=/** @type {HTMLElement|null} */(target.querySelector(".event-index"));
    /** @type {import("./event-range.js").EventSpan[]} */
    let events=[];
    const category=data.interval==="total";
    const simple=!category&&data.interval!=="hour";
    const engine=simple?null:await import("./chart-engine.js");
    if(signal.aborted)return;
    const keyRow = /** @type {HTMLElement} */ (target.querySelector(".chart-key"));
    const ranges = /** @type {HTMLElement} */ (target.querySelector(".chart-range"));
    const menu=/** @type {HTMLButtonElement} */(target.querySelector(".series-options"));
    const dialog=/** @type {HTMLDialogElement} */(target.querySelector(".series-dialog"));
    const hint=document.createElement("small");
    hint.setAttribute("role","status");
    hint.hidden=true;
    keyRow.before(hint);
    menu.hidden=groups.length<2;
    // Let siblings populate their widget bodies before anyone forces layout.
    await Promise.resolve();
    if(signal.aborted)return;
    let plotWidth=node.clientWidth;
    let bodyHeight=target.clientHeight;
    let palette=chartPalette(w);
    const categoryLimit=()=>Math.max(3,Math.floor((plotWidth-70)/86));
    let start=0;
    const windowLimit=4000;
    const groupLimit=4;
    const minWindow=7;
    // Leave room for both axes and a distinct pattern on each bar.
    const autoSize=()=>Math.min(allLabels.length,category?categoryLimit():w.type==="bar"?
      Math.max(minWindow,Math.floor((plotWidth-100)/(9*Math.min(groupLimit,groups.length)))):windowLimit);
    let automatic=true;
    let size=autoSize();
    const pin=linked&&ctx.pin?.widget===w.id?ctx.pin:null;
    const pinnedLabel=pin&&(category?groupLabel(pin.group):pin.date);
    const pinnedIndex=pin?allLabels.indexOf(pinnedLabel):-1;
    if(pinnedIndex>=0)start=Math.floor(pinnedIndex/size)*size;
    let labels=allLabels.slice(start,start+size);
    /** @type {typeof groups|null} */
    let compared=null;
    const pinnedGroup=pin?groups.findIndex(s=>s.name===groupLabel(pin.group)):-1;
    let offset = pinnedGroup<0?0:Math.floor(pinnedGroup/groupLimit)*groupLimit;
    const visibleSeries=()=>(compared??groups.slice(offset,offset+groupLimit))
      .map(s=>({name:s.name,type:s.type,data:"forLabels" in s?s.forLabels(labels):s.data.slice(start,start+size)}));
    let series = visibleSeries();
    const dayLabel = dateLabels(data);
    /** @type {Set<string>} */
    const hidden = new Set();
    /** @param {string[] | null} names */
    function compare(names){
      const byName=new Map(groups.map(s=>[s.name,s]));
      compared=names?names.map(name=>byName.get(name)).filter(s=>s!==undefined):null;
      hidden.clear();
      series=visibleSeries();
      drawChart();
      if(dialog.open)dialog.close();
    }
    function choices(){
      render(html`<form method="dialog" class="row"><strong>Visible series</strong><button>Close</button></form>
        ${series.map(s=>html`<div class="series-choice">
          <button aria-pressed=${!hidden.has(s.name)} @click=${()=>{
            toggleSeries(series.map(item=>item.name),hidden,s.name,false);
            drawChart(); choices();
          }}>${s.name}</button>
          <button @click=${()=>{
            hidden.clear();
            series.filter(item=>item!==s).forEach(item=>hidden.add(item.name));
            drawChart();choices();
          }}>Only</button></div>`)}
        <button @click=${()=>{hidden.clear();drawChart();choices();}}>Show all</button>
        ${groups.length>groupLimit?html`<hr><strong>Compare across groups</strong><div class="group-picker"></div>`:""}`,dialog);
      const picker=/** @type {HTMLElement|null} */(dialog.querySelector(".group-picker"));
      if(picker&&!picker.childElementCount)chooseGroups(picker,groups.map(s=>s.name),compared?.map(s=>s.name)??[],groupLimit,compare);
    }
    menu.addEventListener("click",()=>{render(null,dialog);choices();dialog.showModal();},{signal});
    const measure=w.type==="line"&&groups.length>=2&&groups.length<=groupLimit
      ? document.createElement("canvas").getContext("2d") : null;
    if(measure)measure.font="600 13px system-ui";
    /** @type {Map<string,number>} */
    const widths=new Map();
    const direct = () => !data.goal && !!measure && !hidden.size &&
      canLabelLines(series,plotWidth,bodyHeight,name=>{
        const width=widths.get(name)??measure.measureText(name).width;
        widths.set(name,width);
        return width;
      });
    let inline=false,dense=false;
    /** @param {number} first @param {number} count */
    function range(first,count,auto=false){
      automatic=auto;
      size=Math.min(allLabels.length,count,windowLimit);
      start=Math.min(Math.max(0,first),allLabels.length-1);
      start=Math.floor(start/size)*size;
      labels=allLabels.slice(start,start+size);
      series=visibleSeries();
      drawChart();
    }
    /** @param {number} i @param {boolean} on */
    function emphasize(i,on){
      if(series[i]&&!hidden.has(series[i].name))
        graph.dispatchAction({type:on?"highlight":"downplay",seriesIndex:i});
    }
    function controls(){
      if(!node||signal.aborted)return;
      // Automatic ranges follow the last observed bucket only when the current window is empty.
      // Keep user navigation and zero measurements intact, including after a redraw.
      if(automatic&&!category&&size<allLabels.length&&
        !series.some(s=>!hidden.has(s.name)&&s.data.some(value=>value!=null))){
        const activeGroups=(compared??groups.slice(offset,offset+groupLimit)).filter(s=>!hidden.has(s.name));
        const latest=Math.max(-1,...activeGroups.map(s=>"lastObservation" in s?s.lastObservation():-1));
        if(latest>=0){
          start=Math.floor(latest/size)*size;
          labels=allLabels.slice(start,start+size);
          series=visibleSeries();
        }
      }
      inline=direct();
      const active=series.filter(s=>!hidden.has(s.name));
      if(eventIndex){
        events=eventSpans(w.annotations,data,labels,active.map(s=>s.name));
        eventIndex.hidden=!events.length;
        render(eventList(events.map(e=>e.note)),eventIndex);
      }
      const hasValues=active.some(s=>s.data.some(value=>value!=null));
      const allZero=hasValues&&active.every(s=>s.data.every(value=>value==null||value===0));
      dense=w.type==="bar"?!category&&size>autoSize():labels.length>Math.max(15,plotWidth/10);
      hint.textContent=!hasValues?"No values in this window. Change the range or series.":
        allZero?"All visible measurements are zero.":
        dense&&w.type==="bar"?"Zoom in to separate individual bars.":"";
      hint.hidden=!hint.textContent;
      ranges.hidden=category?size===allLabels.length:allLabels.length<=30&&size===allLabels.length&&autoSize()===allLabels.length;
      if(!ranges.hidden){
        render(html`
          <button aria-label="Previous range" ?disabled=${start===0}
            @click=${()=>range(start-size,size)}>‹</button>
          <span aria-live="polite">${start+1}–${start+labels.length} of ${allLabels.length}
            ${category?"":html`<span class="window-dates">${periodLabel(labels[0],data)}
              → ${periodLabel(labels[labels.length-1],data)}</span>`}</span>
          <button aria-label="Next range" ?disabled=${start+size>=allLabels.length}
            @click=${()=>range(start+size,size)}>›</button>
          ${category?"":html`
            <button aria-label="Zoom in" ?disabled=${size<=minWindow}
              @click=${()=>range(start,Math.max(minWindow,Math.ceil(size/2)))}>+</button>
            <button aria-label="Zoom out" ?disabled=${size===Math.min(allLabels.length,windowLimit)}
              @click=${()=>range(start,size*2)}>−</button>
            <button ?disabled=${!start&&size===Math.min(allLabels.length,windowLimit)}
              @click=${()=>range(0,allLabels.length)}>${allLabels.length>windowLimit?'4,000 buckets':'All'}</button>`}`,ranges);
      }
      // The key has its own layout box. It cannot cover a tick or a data point.
      keyRow.hidden = inline || (groups.length === 1 && (!w.groupBy||category));
      if(!keyRow.hidden&&groups.length===1){
        render(html`<span class=${w.type === "bar" ? "bar-key" : "line-key"} style=${"color:"+palette[0]}></span>
          <strong>${series[0].name}</strong>`,keyRow);
      }else if (!keyRow.hidden) {
        /** @param {number} delta */
        function groupPage(delta) {
          offset += delta;
          hidden.clear();
          series = visibleSeries();
          drawChart();
        }
        render(html`${groups.length > groupLimit ? html`
          ${compared?html`<button @click=${()=>compare(null)}>Browse groups</button>`:html`
          <button aria-label="Previous groups" ?disabled=${!offset}
            @click=${()=>groupPage(-groupLimit)}>‹</button>
          <span aria-live="polite">Groups ${offset+1}–${offset+series.length} of ${groups.length}</span>
          <button aria-label="Next groups" ?disabled=${offset+groupLimit>=groups.length}
            @click=${()=>groupPage(groupLimit)}>›</button>`}` : ""}
          ${series.map((s, i) => html`
          <button type="button" aria-pressed=${!hidden.has(s.name)}
            title=${s.name+" · Select to toggle. Shift + select to isolate."}
            @pointerenter=${()=>emphasize(i,true)} @pointerleave=${()=>emphasize(i,false)}
            @focus=${()=>emphasize(i,true)} @blur=${()=>emphasize(i,false)}
            @click=${(/** @type {MouseEvent} */ event) => {
              toggleSeries(series.map(item=>item.name),hidden,s.name,event.shiftKey);
              drawChart();
            }}>
            <span class=${w.type === "bar" ? "bar-key" : "line-key"}
              data-series=${i} style=${"color:"+palette[i]}></span>${s.name}
          </button>`)}`, keyRow);
      }
    }
    /** @param {{width:number,height:number}} bounds */
    function paint(bounds){
      if(!node||signal.aborted)return;
      const bands=eventBands(events);
      if("paint" in graph){
        const traces=series.map((s,slot)=>({...s,slot,color:palette[slot]})).filter(s=>!hidden.has(s.name));
        graph.paint({traces,labels,inline,bands,calendar:dayLabel,whole,
          unit:data.unit,bar:w.type==="bar",goal:data.goal?Number(data.goal.target):undefined},bounds);
        return;
      }
      const theme=getComputedStyle(node),ink=theme.getPropertyValue("--muted");
      const tickWidth = category ? Math.max(24, Math.min(96, (bounds.width - 96) / labels.length - 10))
        : data.interval === "hour" ? 120 : 84;
      const ticks = category ? categoryTicks(labels, tickWidth) : [];
      const index=/** @type {HTMLElement} */(target.querySelector(".category-index"));
      index.hidden=!category||!ticks.every((t,i)=>t==="#"+(i+1));
      if(!index.hidden)render(html`${labels.map((label,i)=>html`<span><b>#${i+1}</b> ${label}</span>`)}`,index);
      const goal=data.goal?Number(data.goal.target):undefined;
      const visible=series.findIndex(s=>!hidden.has(s.name));
      graph.setOption({
        animation: false,
        color: palette,
        textStyle: { fontFamily: "system-ui", color: ink },
        grid: { left: 12, right: inline ? 100 : 27, top: 32, bottom: 6, containLabel: true },
        tooltip: {
          trigger: "axis", triggerOn:"none", showContent:false, confine:true,
          axisPointer: {type:w.type==="bar"?"shadow":"line",snap:true,
            lineStyle:{color:ink,type:"dashed"},shadowStyle:{color:palette[0],opacity:.12}},
          backgroundColor: theme.getPropertyValue("--panel"),
          borderColor: theme.getPropertyValue("--line"),
          textStyle: { color: theme.getPropertyValue("--ink") },
        },
        legend: {
          show: false,
          selected: Object.fromEntries(series.map((s) => [s.name, !hidden.has(s.name)])),
        },
        xAxis: {
          type: "category",
          data: labels,
          boundaryGap: w.type === "bar" || labels.length === 1,
          axisLine: { lineStyle: { color: theme.getPropertyValue("--axis") } },
          axisLabel: {
            color: ink,
            margin: 15,
            interval:category?0:"auto",
            overflow: "truncate",
            width: tickWidth,
            hideOverlap: true,
            formatter: (/** @type {string} */ label, /** @type {number} */ index) =>
              category ? ticks[index] : /^\d{4}-\d{2}-\d{2}$/.test(label)
                ? dayLabel.format(new Date(label))
                : label,
          },
        },
        yAxis: {
          type: "value",
          minInterval: whole?1:0,
          name: data.unit,
          ...(goal==null?{}:{
            min: (/** @type {{min:number}} */ range)=>Math.min(range.min,goal,0),
            max: (/** @type {{max:number}} */ range)=>Math.max(range.max,goal,0)
          }),
          nameTextStyle: { color: ink, align: "left", width: Math.max(100, bounds.width - 80), overflow: "truncate" },
          axisLabel: { color: ink, hideOverlap:true, formatter:(/** @type {number} */ value)=>
            Math.abs(value)>=100000?(compactTick??=new Intl.NumberFormat("en",{notation:"compact"})).format(value):String(value) },
          splitLine: { lineStyle: { color: theme.getPropertyValue("--line") } },
        },
        series: series.map((s, i) => ({
          ...s,
          markArea: i===visible&&bands.some(b=>b.last>b.first)?{
            silent:true,label:{show:false},itemStyle:{color:ink,opacity:0.09},
            data:bands.filter(b=>b.last>b.first).map(b=>[{xAxis:b.first},{xAxis:b.last}])
          }:undefined,
          markLine: (goal!=null||bands.length)&&i===visible?{
            silent:true, symbol:"none", animation:false, label:{show:false},
            lineStyle:{color:theme.getPropertyValue("--ink").trim(),width:2,type:[10,3,2,3]},
            data:[...(goal==null?[]:[{name:"Target",yAxis:goal}]),
              ...bands.map(b=>({xAxis:b.first,lineStyle:{color:ink,width:1.5,type:"dashed"}}))]
          }:undefined,
          emphasis: {focus:"series",scale:1.6},
          showSymbol: !dense || s.data.some((_,index)=>isolatedPoint(s.data,index)),
          showAllSymbol: true,
          barMaxWidth: 56,
          symbol: ["circle", "diamond", "rect", "triangle"][i % 4],
          symbolSize: dense ? (/** @type {unknown} */ _, /** @type {Item} */ point)=>
            isolatedPoint(s.data,point.dataIndex)?7:0 : 7,
          itemStyle: { color: palette[i % palette.length], borderRadius: [3, 3, 0, 0],
            decal:w.type==="bar"&&i>0?{
              symbol:"rect",color:theme.getPropertyValue("--panel").trim(),dashArrayX:[1,0],
              dashArrayY:[1,5],rotation:[0,-Math.PI/4,0,Math.PI/4][i]
            }:undefined },
          lineStyle: { width: 2.5, type: ["solid", "dashed", "dotted", [8,3,2,3]][i] },
          endLabel: {
            show: inline,
            formatter: () => String(s.name),
            color: theme.getPropertyValue("--ink"),
            fontWeight: 600, fontSize: 13, distance: 9, width: 88, overflow: "truncate",
          },
        })),
      }, {notMerge:true});
    };
    const bounds=()=>({width:node.clientWidth,height:node.clientHeight});
    function drawChart(){
      if(signal.aborted)return;
      clear();
      controls();
      paint(bounds());
    }
    // Range controls and legends affect the remaining plot height. Complete each
    // write and read pass across the shared response before drawing any SVG.
    await Promise.resolve();
    if(signal.aborted)return;
    controls();
    await Promise.resolve();
    if(signal.aborted)return;
    const initial=bounds();
    await Promise.resolve();
    if(signal.aborted)return;
    const graph=engine?engine.initialize(node,initial):timeline(node);
    const clear=reader(node,graph,()=>({series,labels,hidden,palette,events}),data,model.point,signal,
      linked?(group,date)=>detail(model.point(group,date)):undefined,
      ctx.explore?ctx.signal:undefined,highlightKey(data,m,w));
    signal.addEventListener("abort",()=>graph.dispose(),{once:true});
    paint(initial);
    if(pinnedIndex>=0)clear.restore(labels.indexOf(pinnedLabel));
    window.addEventListener("harbor-theme", ()=>{
      palette=chartPalette(w);
      drawChart();
    }, { signal });
    const observer = new ResizeObserver(() => {
      if(signal.aborted)return;
      const current=bounds();
      const changedWidth = plotWidth !== current.width;
      if(!changedWidth && graph.getWidth()===current.width && graph.getHeight()===current.height)return;
      plotWidth=current.width;
      bodyHeight=target.clientHeight;
      if(changedWidth||!target.querySelector(".chart-reading.docked:not([hidden])"))clear();
      const automaticSize=autoSize();
      const adjust=(category||automatic)&&size!==automaticSize;
      const redraw=adjust || (category && changedWidth) || direct()!==inline;
      if(!("paint" in graph))graph.resize(current);
      if(adjust){
        range(start,automaticSize,true);
      }else if(redraw){
        drawChart();
      }else if("paint" in graph){
        graph.resize(current);
      }
    });
    observer.observe(node);
    signal.addEventListener(
      "abort",
      () => {
        observer.disconnect();
      },
      { once: true },
    );
  } catch (e) {
    // A snapshot cannot recover by refreshing the live publication.
    if(captured)throw e;
    if (!signal.aborted && !draft && e instanceof Error && e.message === "stale revision") {
      publicationChanged();
      return;
    }
    if(signal.aborted)return;
    target.dataset.degraded="true";
    const plot=target.querySelector(".plot,.advanced-chart");
    if(plot){
      const message=document.createElement("p");
      render(html`Chart unavailable. View the values below.
        ${draft?"Save changes before reloading.":html`<button
          @click=${()=>location.reload()}>Reload dashboard</button>`}`,message);
      plot.replaceWith(message);
      return;
    }
    render(
        html`<p>
          ${e instanceof Error && e.message === "too many points" ? "Too many points. Use a shorter range or limit the groups." : e instanceof Error && e.message === "stale revision" ? html`Publication changed. <button @click=${ctx.refresh}>Reload dashboard</button>` : e instanceof Error ? e.message : "Unable to load this widget"}
        </p>`,
        target,
      );
  }
}

/** @param {Item[]} points */
function trend(points){
  const plot=sparkPath(points);
  if(!plot)return html`<small>Daily trend needs two readings</small>`;
  return html`<div class="daily-trend" title=${plot.from+" – "+plot.to}>
    <svg aria-hidden="true" viewBox="0 0 120 32"><path d=${plot.path}></path></svg>
    ${plot.trend} · first to last day</div>`;
}

/** @param {HTMLElement} node @param {AbortSignal} channel @param {AbortSignal} signal
 * @param {string|null} key */
function linkReport(node,channel,signal,key){
  /** @param {Event} event */
  const broadcast=event=>{
    const bar=event.target instanceof Element?event.target.closest("[data-bucket]"):null;
    const label=event.type==="pointerleave"||event.type==="focusout"?null:bar?.getAttribute("data-bucket");
    channel.dispatchEvent(new CustomEvent("inspect-bucket",{detail:{key,label,node}}));
  };
  for(const name of ["pointerover","pointerleave","focusin","focusout"])
    node.addEventListener(name,broadcast,{signal});
  channel.addEventListener("inspect-bucket",event=>{
    const incoming=/** @type {CustomEvent} */(event).detail;
    if(incoming.key!==key||incoming.node===node)return;
    for(const column of node.querySelectorAll("[data-bucket]"))
      column.classList.toggle("linked-bucket",column.getAttribute("data-bucket")===incoming.label);
  },{signal});
}
