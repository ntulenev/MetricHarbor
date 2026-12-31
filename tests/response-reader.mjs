import Ajv from "ajv/dist/2020.js";
import assert from "node:assert/strict";

// Compile the schema advertised to callers, including the component it references.
export function responseReader(spec,path,method="get",status=200){
  const schema=spec.paths[path][method].responses[status].content["application/json"].schema;
  const validate=new Ajv({strict:false,validateFormats:false}).compile({components:spec.components,...schema});
  return text=>{
    const value=JSON.parse(text);
    assert.ok(validate(value),path+" "+JSON.stringify(validate.errors));
    return value;
  };
}
