const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('./maintenance.js'),C=require('./core.js');
function fixtures(){
  return {a:{$id:'https://example.org/a',type:'object',$defs:{Value:{type:'string'},Dead:{$ref:'#/$defs/Dead'}},properties:{
    tree:{type:'object',properties:{child:{$ref:'#/properties/tree'},label:{$ref:'#/$defs/Value'}},examples:[{$ref:'literal'}]},
    other:{$ref:'b#/$defs/B'}}},
    b:{$defs:{B:{$ref:'a#/properties/tree/properties/label'}},dependentSchemas:{x:{$ref:'a#/properties/tree'}}}};
}
test('extract, rename, move across files and preserve outgoing, incoming and recursive links',()=>{
  const reg=fixtures(),original=structuredClone(reg);
  const r=M.relocate(reg,'a','/properties/tree','a','A/% ~#');
  assert.deepEqual(reg,original);
  assert.equal(M.references(r.schemas).some(x=>x.error),false);
  const t=M.relocate(r.schemas,'a',r.path,'a','Tree');
  const {schemas:s}=M.relocate(t.schemas,'a',t.path,'b','Type');
  assert.equal(s.b.$defs.Type.properties.child.$ref,'#/$defs/Type');
  assert.equal(s.b.$defs.Type.properties.label.$ref,'a#/$defs/Value');
  assert.equal(s.b.$defs.Type.examples[0].$ref,'literal');
  assert.equal(s.b.$defs.B.$ref,'#/$defs/Type/properties/label');
  assert.equal(s.b.dependentSchemas.x.$ref,'#/$defs/Type');
  assert.equal(s.a.properties.tree.$ref,'b#/$defs/Type');
  assert.throws(()=>M.relocate(reg,'a','/properties/tree','b','B'));
});
test('self contained bundle handles collisions, external cycles, unresolved dependencies',()=>{
  const r=fixtures();r.a.$defs.b=false;r.b.$id='https://example.org/b';
  const a=M.bundle(r,'a');assert.equal(a.$defs.b2.$id,undefined);
  assert.ok(M.references({a}).every(x=>x.s.$ref.startsWith('#')&&!x.error));
  assert.deepEqual(C.validate({a},'a',a,{other:'yes'}),[]);
  assert.equal(C.validate({a},'a',a,{other:3}).length,1);
  assert.throws(()=>M.bundle({a:r.a},'a'),/Missing/);
});
test('detect unused recursive definitions, structurally similar objects, field order',()=>{
  const r=fixtures();r.a.properties.more=C.clone(r.a.properties.tree);r.a.properties.more.title='Other';
  const {unused,duplicates}=M.inspect(r);assert.deepEqual(unused.map(n=>n.path),['/$defs/Dead']);
  assert.ok(duplicates.some(d=>d.exact));M.reorder(r.a,2,0);
  assert.equal(Object.keys(r.a.properties)[0],'more');
});
test('diff classifies simple changes in both directions, conservatively flags composition',()=>{
  const before={required:['x'],properties:{x:{enum:['a','b']},y:{minimum:1}}};
  const after={required:['x','y'],properties:{x:{enum:['a','b','c']},y:{minimum:2,description:'Text'}}};
  assert.deepEqual(M.diff(before,after).map(d=>d.impact),['narrower','wider','narrower','annotation']);
  assert.deepEqual(M.diff(after,before).map(d=>d.impact),['wider','narrower','wider','annotation']);
  assert.equal(M.diff({not:{minimum:1}},{not:{minimum:2}})[0].impact,'review');
});

test('branch edits protect inbound links and repair shifted boolean targets and markers',()=>{
  const reg={a:{oneOf:[true,false,{type:'integer'}]},b:{$ref:'a#/oneOf/1'}};
  const marks={'{"doc":"a","path":"/oneOf/1"}':{star:true}};
  assert.throws(()=>M.shiftBranch(reg,'a','','/oneOf/1','drop',marks),/Still referenced/);
  M.shiftBranch(reg,'a','','/oneOf/0','drop',marks);reg.a.oneOf.shift();
  assert.equal(reg.b.$ref,'a#/oneOf/0');assert.equal(C.resolve(reg,'b',reg.b.$ref).schema,false);
  assert.equal(marks['{"doc":"a","path":"/oneOf/0"}'].star,true);
  M.shiftBranch(reg,'a','','/oneOf/1','up',marks);reg.a.oneOf.reverse();
  assert.equal(reg.b.$ref,'a#/oneOf/1');
});
test('duplicating selected types rewires their shared and recursive links',()=>{
  const reg=fixtures(),nodes=C.index(reg).nodes.filter(n=>n.doc==='a'&&['/properties/tree','/$defs/Value'].includes(n.path));
  const {schemas:{b}}=M.duplicate(reg,'b',nodes);
  assert.equal(b.$defs.treeCopy.properties.child.$ref,'#/$defs/treeCopy');
  assert.equal(b.$defs.treeCopy.properties.label.$ref,'#/$defs/ValueCopy');
});
