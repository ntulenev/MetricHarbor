// Runs in the page after the plots mark, with no request interception or extra
// browser round trips. Use an explicit allowlist, never serialize a whole entry.
export function browserTimings(clock = performance) {
  const [doc] = clock.getEntriesByType("navigation");
  const resources = clock.getEntriesByType("resource");
  const paint = clock.getEntriesByType("paint");
  const app = doc.serverTiming?.find(t => t.name === "app")?.duration;
  const whole = value => Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  return {
    origin:clock.timeOrigin,
    documentEnd:Math.round(doc.responseEnd),
    navigation:{
      fetchStart:whole(doc.fetchStart),
      domainLookupStart:whole(doc.domainLookupStart), domainLookupEnd:whole(doc.domainLookupEnd),
      connectStart:whole(doc.connectStart), connectEnd:whole(doc.connectEnd),
      requestStart:whole(doc.requestStart), responseStart:whole(doc.responseStart),
      transferSize:whole(doc.transferSize), status:whole(doc.responseStatus),
      // A wholly cached entry can carry the server timing of an older response.
      app:doc.transferSize > 0 && Number.isFinite(app) && app >= 0 ? app : null,
      domInteractive:whole(doc.domInteractive), domContentLoaded:whole(doc.domContentLoadedEventEnd),
      loadEnd:whole(doc.loadEventEnd),
      firstPaint:whole(paint.find(e => e.name === "first-paint")?.startTime),
      contentfulPaint:whole(paint.find(e => e.name === "first-contentful-paint")?.startTime)
    },
    scriptEnd:Math.round(resources
      .find(r=>new URL(r.name).pathname==="/app.js")?.responseEnd??0),
    api:resources.filter(r => new URL(r.name).pathname.startsWith("/api/v1/"))
      .map(r => ({
        route:new URL(r.name).pathname.endsWith("/dashboards/names") ? "names" :
          new URL(r.name).pathname.includes("/alerts/markers/") ? "markers" :
          /\/views(?:\/|$)/.test(new URL(r.name).pathname) ? "views" :
          new URL(r.name).pathname.includes("/dashboards/") ?
          (new URL(r.name).pathname.endsWith("/series") ? "series" : "publication") :
          (new URL(r.name).pathname.endsWith("/me") ? "me" :
            new URL(r.name).pathname.endsWith("/metrics") ? "metrics" : "projects"),
        start:Math.round(r.startTime), request:Math.round(r.requestStart),
        headers:Math.round(r.responseStart), end:Math.round(r.responseEnd),
        bytes:r.decodedBodySize,
        server:Object.fromEntries(r.serverTiming.filter(t => ["sql","app","db","pool","locks"].includes(t.name))
          .map(t => [t.name, Number(t.description || t.duration)]))
      })),
    data:Math.round(clock.getEntriesByName("harbor-data")[0].startTime),
    plots:Math.round(clock.getEntriesByName("harbor-plots")[0].startTime),
    series:resources.filter(r => new URL(r.name).pathname.endsWith("/series"))
      .map(r => ({url:r.name, begin:Math.round(r.startTime), end:Math.round(r.responseEnd)}))
  };
}

// A delayed runner can affect Playwright dispatch and observation of an otherwise
// healthy page. Check the last partial interval too, in case the timer never fired.
export function watchWave(wave, ticks) {
  const intervalMs = 100;
  const start = ticks();
  let previous = start, peakLag = 0, lagAt = null;
  const pulse = () => {
    const now = ticks();
    const lag = now - previous - intervalMs;
    if (lag > peakLag) {
      peakLag = lag;
      lagAt = now;
    }
    previous = now;
  };
  const timer = setInterval(pulse, intervalMs);
  return () => {
    clearInterval(timer);
    pulse();
    return {wave, start, end:previous, peakLag:Math.round(peakLag), lagAt};
  };
}
