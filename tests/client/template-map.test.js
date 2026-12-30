import test from "node:test";
import assert from "node:assert/strict";
import {mismatches,compatibleFields,parseTemplate} from "../../client/template-map.js";

test("identical codes need explicit selection and compatible units, calendar and field types",()=>{
  const source={key:"volume",unit:"orders",aggregation:"sum",grain:"day",goal:{}};
  const metric={key:"volume",unit:"releases",aggregation:"avg",dimensions:["site","team"],
    schema:{grain:"instant",fields:[{key:"site",type:"date"},{key:"team",type:"text"},{key:"area",type:"text"}]}};
  assert.equal(mismatches(source,undefined).length,1);
  assert.equal(mismatches(source,metric).length,4);
  assert.deepEqual(compatibleFields(metric,{type:"text"}),[{key:"team",type:"text"}]);
  for(const file of ["{}","null","not json",'{"pages":[],"metrics":[]}'])assert.throws(()=>parseTemplate(file));
});
