import assert from "node:assert/strict";
import {responseReader} from "./response-reader.mjs";

// Generate a GET client from the operation's declared request parameters and response schema.
// The transport owns the origin and credentials. Only the local route template is accepted.
function dashboardClient(spec,send){
  const root="/api/v1/projects";
  const path=root+"/{projectId}/dashboards/{id}";
  const parameters=spec.paths[path].get.parameters.filter(p=>p.in==="path");
  const read=responseReader(spec,path);
  return async values=>{
    let relative=path.slice(root.length);
    for(const parameter of parameters){
      const {name,schema}=parameter;
      assert.equal(parameter.required,true);
      assert.equal(schema.type,"string");
      assert.equal(schema.format,"uuid");
      assert.match(values[name],/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i);
      relative=relative.replace("{"+name+"}",encodeURIComponent(values[name]));
    }
    assert.doesNotMatch(relative,/[{}]/);
    return read(JSON.stringify(await send(relative)));
  };
}

export async function generatedDashboard(spec,send,projectId,id){
  const get=dashboardClient(spec,send);
  const dashboard=await get({projectId,id});
  assert.equal(dashboard.id,id);
  const widgets=dashboard.design.pages.flatMap(page=>page.sections.flatMap(section=>section.widgets));
  for(const key of ["groupBy","filterField"]){
    assert.ok(widgets.some(widget=>widget[key]===null),key+" must include null");
    assert.ok(widgets.some(widget=>typeof widget[key]==="string"),key+" must include a scalar");
  }
  // Nullable scalar mappings must still reject unrelated JSON shapes.
  const invalid=structuredClone(dashboard);
  invalid.design.pages[0].sections[0].widgets[0].groupBy={value:"region"};
  const malformed=dashboardClient(spec,async()=>invalid);
  await assert.rejects(malformed({projectId,id}),/groupBy/);
}
