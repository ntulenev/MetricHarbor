import test from "node:test";
import assert from "node:assert/strict";
import {plot} from "../../client/advanced-plot.js";
import {pairedScale,heatScale} from "../../client/advanced-series.js";

// Check the numeric attributes and paths supplied to Lit without a browser.
function checkGeometry(value){
  if(Array.isArray(value))value.forEach(checkGeometry);
  else if(value?.strings&&Array.isArray(value.values))checkGeometry(value.values);
  else if(typeof value==="number")assert.ok(Number.isFinite(value));
  else if(typeof value==="string")assert.doesNotMatch(value,/NaN|Infinity|undefined/);
}

test("Advanced plots keep finite geometry at narrow widths and when the first series is hidden",()=>{
  const labels=["2028-02-28","2028-02-29","2028-03-01"];
  const rows=[
    {name:"North",slot:0,values:[0,1.3,-1],color:"#123456"},
    {name:"A long group label across dates",slot:1,values:[5,null,2],color:"#654321"}
  ];
  const readings=rows.map(({values})=>({points:values.map(value=>({value}))}));
  const charts=[{}, {axes:pairedScale(readings)}, {domain:heatScale(readings.flatMap(x=>x.points))}];
  for(const width of [160,220,375,900]){
    for(const options of charts){
      for(const active of [rows,rows.slice(1)]){
        const result=plot({width,labels,rows:active,prefix:"demo-",events:[{first:1,last:1}],...options});
        assert.ok(result.left>=0&&result.span>0&&result.left+result.span<=width);
        assert.ok(result.top<result.bottom);
        checkGeometry(result.graphic);
      }
    }
  }
});
