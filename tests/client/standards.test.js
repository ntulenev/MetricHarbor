import {test} from "node:test";
import assert from "node:assert/strict";
import {standard} from "../../client/project-standard.js";
import {changes} from "../../client/standard-changes.js";

test("portable standards omit identities and isolate schema and version conflicts",()=>{
  const schema={key:"events",name:"Events",id:"private",fields:[],timeZone:"UTC",grain:"instant"};
  const m={key:"volume",name:"Volume",dataset:"events",pin:3,aggregation:"countRows",unit:"events",
    precision:0,dimensions:[],owner:"private",schema,version:2};
  const source={name:"Daily",version:"1.2.0",format:"project-standard/1",metrics:[m],schemas:[schema],layouts:[]};
  const kit=standard(source);
  assert.doesNotMatch(JSON.stringify(kit),/private/);
  assert.throws(()=>standard({...source,metrics:[m,m]}));
  assert.throws(()=>standard({...source,schemas:[]}));
  assert.throws(()=>standard({...source,version:"next"}));
  assert.equal(changes(kit,[],[]).calculations[0].state,"Needs dataset");
  assert.equal(changes(kit,[schema],[]).calculations[0].state,"Create");
  for(const version of [1,2,3]){
    const [result]=changes(kit,[schema],[{...m,version}]).calculations;
    assert.equal(result.state,"Matched");
    assert.equal(result.versionMismatch,version!==3);
  }
  assert.equal(changes(kit,[schema],[{...m,unit:"units"}]).calculations[0].state,"New version");
  assert.equal(changes(kit,[{...schema,grain:"day"}],[m]).calculations[0].state,"Conflict");
  assert.equal(changes(kit,[schema],[{...m,schema:{id:"other"}}]).calculations[0].state,"Conflict");
});
