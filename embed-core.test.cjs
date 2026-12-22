const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('./core.js');
test('additionalProperties defaults to allowed; explicit closure and dictionary constraints remain',()=>{
 const s={type:'object',properties:{name:{type:'string'}}};
 assert.deepEqual(C.validate({},'',s,{name:'A',extra:1}),[]);
 assert.equal(C.validate({},'',{...s,additionalProperties:false},{extra:1}).length,1);
 assert.equal(C.validate({},'',{...s,additionalProperties:{type:'integer'}},{name:'A',count:'bad'}).length,1);
});
test('all matching patterns constrain declared properties and additional entries',()=>{
 const s={type:'object',properties:{name:{type:'string'}},patternProperties:{'^n':{minLength:3},'e$':{maxLength:4}},additionalProperties:false};
 assert.deepEqual(C.validate({},'',s,{name:'Anna'}),[]);
 assert.ok(C.validate({},'',s,{name:'Al'}).length);
 assert.ok(C.validate({},'',s,{name:'Albert'}).length);
 assert.ok(C.validate({},'',s,{extra:1}).length);
});
test('references resolve boolean false schemas and preserve forbidden semantics',()=>{
 const reg={'Never.schema.json':false,'Root.schema.json':{$ref:'Never.schema.json'}};
 assert.equal(C.resolve(reg,'Root.schema.json','Never.schema.json').schema,false);
 assert.equal(C.validate(reg,'Root.schema.json',reg['Root.schema.json'],{}).length,1);
});
