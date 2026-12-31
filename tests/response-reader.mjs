import Ajv from "ajv/dist/2020.js";
import assert from "node:assert/strict";

// Compile the schema advertised to callers, including the component it references.
export function responseReader(spec,path){
  const schema=spec.paths[path].get.responses[200].content["application/json"].schema;
  const validate=new Ajv({strict:false}).compile({components:spec.components,...schema});
  return text=>{
    const value=JSON.parse(text);
    assert.ok(validate(value),path+" "+JSON.stringify(validate.errors));
    return value;
  };
}
