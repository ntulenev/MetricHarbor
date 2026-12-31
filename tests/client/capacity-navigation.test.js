import test from "node:test";
import assert from "node:assert/strict";
import {browserTimings, watchWave} from "../../build/capacity-navigation.mjs";

function snapshot(documentOverrides = {}, paint = []) {
  const navigation = [{
    name:"https://synthetic.invalid/private", fetchStart:1, domainLookupStart:2, domainLookupEnd:3,
    connectStart:3, connectEnd:5, requestStart:7.1, responseStart:13100.8, responseEnd:13110.9,
    responseStatus:200, transferSize:300, domInteractive:13120, domContentLoadedEventEnd:13144,
    loadEventEnd:13150, serverTiming:[
      {name:"app", duration:7.4, description:"private"}, {name:"private", duration:852}
    ],
    ...documentOverrides
  }];
  const resource = [
    {name:"https://synthetic.invalid/app.js", responseEnd:13130},
    {name:"https://synthetic.invalid/api/v1/dashboards/1/pages/2/series?publication=3",
      startTime:13199, requestStart:13200, responseStart:13201, responseEnd:13202,
      decodedBodySize:2048, serverTiming:[{name:"app", duration:0.5}]}
  ];
  return browserTimings({
    timeOrigin:16000,
    getEntriesByType:kind => ({navigation, resource, paint})[kind],
    getEntriesByName:key => [{startTime:{"harbor-data":13220.1,"harbor-plots":13320.6}[key]}]
  });
}

test("navigation preserves a long document wait in the scored measurements", () => {
  const sample = snapshot({}, [
    {name:"first-paint", startTime:13136}, {name:"first-contentful-paint", startTime:13154}
  ]);
  assert.deepEqual(sample.navigation, {
    fetchStart:1, domainLookupStart:2, domainLookupEnd:3, connectStart:3, connectEnd:5,
    requestStart:7, responseStart:13101, transferSize:300, status:200, app:7.4,
    domInteractive:13120, domContentLoaded:13144, loadEnd:13150, firstPaint:13136, contentfulPaint:13154
  });
  assert.equal(sample.documentEnd, 13111);
  assert.equal(sample.scriptEnd, 13130);
  assert.equal(sample.series[0].begin, 13199);
  assert.equal(sample.api[0].server.app, 0.5);
  assert.equal(sample.api[0].end, 13202);
  assert.equal(sample.data, 13220);
  assert.equal(sample.plots, 13321);
});

test("stale, invalid and absent document timing remains unknown without exporting identifiers", () => {
  for (const change of [{transferSize:0}, {serverTiming:[]}, {serverTiming:undefined},
    {serverTiming:[{name:"app", duration:"private"}]}, {serverTiming:[{name:"app", duration:-1}]}]) {
    const {navigation} = snapshot(change);
    assert.equal(navigation.app, null);
    assert.equal(navigation.contentfulPaint, null);
    assert.ok(Object.values(navigation).every(v => v === null || Number.isFinite(v)));
  }
  assert.equal(snapshot({serverTiming:[{name:"app", duration:0}]}).navigation.app, 0);
});

test("the runner delay probe includes its last interval, resets per wave and excludes post-wave work", () => {
  let now = 220;
  const finish = watchWave(-1, () => now);
  now += 13100;
  assert.deepEqual(finish(), {wave:-1, start:220, end:13320, lagAt:13320, peakLag:13000});
  now += 300;
  const next = watchWave(0, () => now);
  now += 80;
  assert.deepEqual(next(), {wave:0, start:13620, end:13700, lagAt:null, peakLag:0});
});
