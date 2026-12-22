const {test}=require('node:test'),assert=require('node:assert/strict'),{infer}=require('./inference.js'),C=require('./core.js');
test('frequencies, mixed and nullable types, enum threshold, nested array observations',()=>{
  const samples=['a','b','a','b'].map((k,i)=>({k,id:i,x:i?null:'yes',list:[[],[1,false]],...(i?{p:{v:i}}:{})}));
  const {schema:s,observations}=infer(samples);
  assert.deepEqual(s.properties.k.enum,['a','b']);assert.equal(s.properties.id.enum,undefined);
  assert.deepEqual(s.properties.x.type,['null','string']);assert.deepEqual(s.properties.list.items.items.type,['boolean','integer']);
  assert.equal(s.required.includes('p'),false);
  assert.ok(infer(samples,{threshold:75}).schema.required.includes('p'));
  assert.equal(observations.find(o=>o.path==='/properties/p').count,3);
  for(const v of samples)assert.deepEqual(C.validate({s},'s',s,v),[]);
});
test('nested extraction with hostile field names and independent sibling shapes',()=>{
  const x={v:2},v=JSON.parse('{"__proto__":3}');v['a/~%']={x};v.b={x};v.c=x;
  const {schema:s}=infer([v]);
  assert.equal(Object.keys(s.$defs).length,2);
  assert.deepEqual(C.validate({s},'s',s,v),[]);assert.ok(C.own(s.properties,'__proto__'));
  assert.equal(infer([v],{extract:false}).schema.$defs,undefined);
});
test('merge preserves constraints, avoids $defs collisions and does not mutate inputs',()=>{
  const existing={type:'object',properties:{a:{type:'string',pattern:'^a'}},$defs:{X:{const:0}}};
  const {schema:s}=infer([{a:1,x:{n:1},y:{n:2}}],{existing});
  assert.deepEqual(s.properties.a,existing.properties.a);assert.equal(existing.properties.x,undefined);
  assert.deepEqual(s.$defs.X,{const:0});assert.equal(s.properties.x.$ref,'#/$defs/X2');
});
test('formats opt in, empty samples and boolean, empty array, scalar roots',()=>{
  assert.throws(()=>infer([]));assert.equal(infer(['2024-02-29']).schema.format,undefined);
  assert.equal(infer(['2024-02-29'],{formats:true}).schema.format,'date');
  assert.deepEqual(infer([[]]).schema.items,{});assert.equal(infer([false]).schema.type,'boolean');
});

test('mixed object/array columns keep distinct item constraints during extraction',()=>{
  const samples=[{a:{v:1},b:{v:1}},{a:[true],b:['ok']}];
  const {schema:s}=infer(samples);
  assert.equal(s.$defs,undefined);
  for(const value of samples)assert.deepEqual(C.validate({s},'s',s,value),[]);
});
