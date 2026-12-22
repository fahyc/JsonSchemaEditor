const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('./core.js');
const errors=(s,v)=>C.validate({root:s},'root',s,v);
test('contains, tuple and unevaluated items share successful annotations',()=>{
  const s={prefixItems:[{type:'string'}],contains:{type:'number'},minContains:1,maxContains:2,unevaluatedItems:false};
  assert.deepEqual(errors(s,['a',1,2]),[]);
  assert.match(errors(s,['a'])[0].message,/At least/);
  assert.match(errors(s,['a',1,2,3])[0].message,/At most/);
  assert.equal(errors(s,['a',1,false])[0].path,'/2');
  assert.deepEqual(errors({contains:false,minContains:0},[1]),[]);
  assert.deepEqual(C.seed({},'',{type:'array',prefixItems:[{const:1},{const:2}],minItems:2}),[1,2]);
});
test('dependent rules, patterns, conditional and $ref cover distinct keys',()=>{
  const s={properties:{a:{}},dependentRequired:{a:['b/c']},dependentSchemas:{a:{properties:{'b/c':{type:'string'}}}},
    patternProperties:{'^z':{type:'number'}},if:{required:['a']},then:{$ref:'#/$defs/rule'},$defs:{rule:{properties:{d:{}}}},unevaluatedProperties:false};
  assert.deepEqual(errors(s,{a:0,'b/c':'',z:1,d:true}),[]);
  assert.equal(errors(s,{a:0})[0].path,'/b~1c');
  assert.deepEqual(errors(s,{d:true,'b/c':1}).map(x=>x.path),['/d','/b~1c']);
  assert.equal(errors({if:false,else:false},{}).length,1);
  assert.equal(errors({propertyNames:false},{a:1}).length,1);
});
test('anyOf collects every successful branch, never failed or cousin annotations',()=>{
  const s={anyOf:[{properties:{a:{}}},{properties:{b:{}}},{required:['missing'],properties:{c:{}}}],unevaluatedProperties:false};
  assert.deepEqual(errors(s,{a:1,b:2,c:3}).map(e=>e.path),['/c']);
  assert.equal(errors({allOf:[{properties:{x:{}}},{unevaluatedProperties:false}]},{x:1}).length,1);
});
test('formats opt in, calendar and network values, unknown annotations',()=>{
  assert.equal(errors({format:'date'},'bad').length,0);
  C.settings.formats=true;
  try{
    for(const [format,valid,bad] of [['date','2024-02-29','2023-02-29'],['time','12:35:12Z','23:67:00Z'],['date-time','2026-12-22T13:05:02+03:00','now'],['ipv4','192.168.0.1','256.0.1.1'],['ipv6','::1','1234'],['uuid','67890abc-1234-5678-abcd-123456789012','abc'],['uri','urn:id:42','abc'],['email','a@b.com','a@@b'],['hostname','a.com','-my.com']]){
      assert.deepEqual(errors({format},valid),[]);assert.ok(errors({format},bad).length);
    }
    assert.deepEqual(errors({format:'custom'},'bad'),[]);
  }finally{C.settings.formats=false;}
});

test('common fields and tag-specific fields coexist in generated variants',()=>{
  const base={type:'object',properties:{id:{const:1}},required:['id'],unevaluatedProperties:false,
    oneOf:['ok','error'].map(tag=>({type:'object',properties:{kind:{const:tag}},required:['kind']}))};
  for(const variant of base.oneOf){
    const v=C.seedVariant({s:base},'s',base,variant);
    assert.deepEqual(errors(base,v),[]);
    assert.deepEqual(C.effective({s:base},'s',base,v).schema.required,['id','kind']);
    assert.equal(errors(base,{...v,extra:true}).length,1);
  }
});
test('new nested schema locations participate in the graph and reference discovery',()=>{
  const root={type:'object',dependentSchemas:{x:{$ref:'#/$defs/Other'}},patternProperties:{'^a':{$ref:'#/$defs/Other'}},$defs:{Other:{type:'object'}}};
  const g=C.index({a:root});assert.equal(g.edges.filter(e=>e.to==='a#/$defs/Other').length,2);
  assert.equal(C.index({root:false}).nodes.length,1);
  assert.throws(()=>C.resolve({a:{$id:'relative'},b:{}},'a','absent.json'),/Missing/);
});
