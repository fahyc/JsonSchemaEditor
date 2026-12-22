/* Dependency-free JSON Schema tools for the game contracts. Browser + Node. */
(function (root) {
  'use strict';
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const esc = s => String(s).replace(/~/g,'~0').replace(/\//g,'~1');
  const unesc = s => s.replace(/~1/g,'/').replace(/~0/g,'~');
  const at = (o,p) => p === '' ? o : p.split('/').slice(1).reduce((v,k)=>own(v,unesc(k))?v[unesc(k)]:undefined,o);
  function put(o,p,v) { const ks=p.split('/').slice(1).map(unesc); const k=ks.pop(); const parent=ks.reduce((a,b)=>a[b],o); Object.defineProperty(parent,k,{value:v,writable:true,enumerable:true,configurable:true}); }
  function remove(o,p) { const ks=p.split('/').slice(1).map(unesc); const k=ks.pop(); const parent=ks.reduce((a,b)=>a[b],o); Array.isArray(parent)?parent.splice(+k,1):delete parent[k]; }
  const equal = (a,b) => a === b || (!!a && !!b && typeof a==='object' && typeof b==='object' && Array.isArray(a)===Array.isArray(b) && Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k])));
  const typeOf = v => v===null?'null':Array.isArray(v)?'array':typeof v;
  const isType = (v,t) => t==='integer'?Number.isInteger(v):t==='number'?typeof v==='number'&&Number.isFinite(v):typeOf(v)===t;
  function resolve(reg, doc, ref) {
    const pos=ref.indexOf('#'), file=pos<0?ref:ref.slice(0,pos), fragment=pos<0?'':decodeURIComponent(ref.slice(pos+1));
    let target=doc;
    if(file) { target=Object.keys(reg).find(k=>k===file || reg[k].$id===file); if(!target) { let abs; try { abs=new URL(file,reg[doc]?.$id || 'https://local/'+doc).href; } catch {} target=Object.keys(reg).find(k=>(abs!==undefined&&reg[k].$id===abs) || k===file.split('/').pop()); } }
    if(!target || !own(reg,target)) throw Error('Missing schema: '+file);
    if(fragment && !fragment.startsWith('/')) throw Error('Unsupported reference anchor: '+ref);
    const schema=at(reg[target],fragment); if(schema===undefined) throw Error('Unresolved reference: '+ref);
    return {doc:target,path:fragment,schema,key:target+'#'+fragment};
  }
  // Only walk schema-valued keywords. Examples and defaults may contain literal "$ref" keys.
  const maps=['properties','$defs','definitions','patternProperties','dependentSchemas'];
  const lists=['oneOf','anyOf','allOf','prefixItems'];
  const singles=['items','additionalProperties','propertyNames','if','then','else','not','contains','unevaluatedProperties','unevaluatedItems','contentSchema'];
  function children(s,visit,p=''){
    if(!s||typeof s!=='object')return;
    for(const k of maps)for(const [name,v] of Object.entries(s[k]||{}))visit(v,p+'/'+k+'/'+esc(name),k,name);
    for(const k of lists)if(Array.isArray(s[k]))s[k].forEach((v,i)=>visit(v,p+'/'+k+'/'+i,k,i));
    for(const k of singles)if(own(s,k))visit(s[k],p+'/'+k,k);
  }
  function walk(s,visit,p=''){
    if(visit(s,p)!==false)children(s,(v,path)=>walk(v,visit,path),p);
  }
  const date=s=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const d=new Date(s+'T00:00:00Z');return !isNaN(d)&&d.toISOString().startsWith(s);
  };
  const time=s=>/^(?:[01]\d|2[0-3]):[0-5]\d:(?:[0-5]\d|60)(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.test(s);
  const formats={
    'date-time':s=>date(s.slice(0,10))&&/^t/i.test(s.slice(10))&&time(s.slice(11)),date,time,
    uuid:s=>/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s),
    email:s=>/^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)*$/.test(s),
    ipv4:s=>s.split('.').length===4&&s.split('.').every(n=>/^(0|[1-9]\d{0,2})$/.test(n)&&Number(n)<=255),
    ipv6:s=>{try{return /^[a-f\d:.]+$/i.test(s)&&!!new URL('http://['+s+']/');}catch{return false;}},
    uri:s=>{try{return !/[\s<>"]|%(?![\da-f]{2})/i.test(s)&&!!new URL(s);}catch{return false;}},
    hostname:s=>s.length<=253&&s.split('.').every(part=>/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(part))
  };
  const settings={formats:false,standards:false};
  function validate(reg, doc, schema, value, path='', stack=new Set(),evaluated=new Set()) {
    const errors=[], add=message=>errors.push({path,message});
    if(schema===false) {add('Value is not allowed');return errors;} if(schema===true) return errors;
    if(!schema || typeof schema!=='object') {add('Invalid schema');return errors;}
    const check=(s,v=value,p=path,d=doc,st=stack,output)=>validate(reg,d,s,v,p,st,output);
    // Nested applicators have their own scope. Only successful branches contribute annotations.
    const seen=new Set();
    const branch=(rule,d=doc,st=stack)=>{
      const names=new Set(),issues=check(rule,value,path,d,st,names);
      if(!issues.length)for(const key of names)seen.add(key);
      return issues;
    };
    if(typeof schema.$ref==="string") { try { const r=resolve(reg,doc,schema.$ref), token=r.key+'@'+path; if(stack.has(token)) {add('Non-productive reference cycle');return errors;} const next=new Set(stack);next.add(token);errors.push(...branch(r.schema,r.doc,next)); } catch(e) {add(e.message);} }
    if(schema.type && ![].concat(schema.type).some(t=>isType(value,t))) add('Expected '+[].concat(schema.type).join(' or '));
    if(own(schema,'const')&&!equal(value,schema.const)) add('Must equal '+JSON.stringify(schema.const));
    if(schema.enum&&!schema.enum.some(v=>equal(v,value))) add('Choose one of the allowed values');
    if(typeof value==='string') {
      if(settings.formats&&own(formats,schema.format)&&!formats[schema.format](value))add('Expected '+schema.format+' format');
      const len=[...value].length;
      if(schema.minLength!==undefined&&len<schema.minLength)add('Minimum length is '+schema.minLength);
      if(schema.maxLength!==undefined&&len>schema.maxLength)add('Maximum length is '+schema.maxLength);
      if(schema.pattern) {try {if(!new RegExp(schema.pattern,'u').test(value))add('Must match '+schema.pattern);}catch {add('Invalid regular expression in schema');}}
    }
    if(typeof value==='number') {
      if(!Number.isFinite(value))add('Must be a finite number');
      if(schema.minimum!==undefined&&value<schema.minimum)add('Minimum is '+schema.minimum);
      if(schema.maximum!==undefined&&value>schema.maximum)add('Maximum is '+schema.maximum);
      if(schema.exclusiveMinimum!==undefined&&value<=schema.exclusiveMinimum)add('Must be greater than '+schema.exclusiveMinimum);
      if(schema.exclusiveMaximum!==undefined&&value>=schema.exclusiveMaximum)add('Must be less than '+schema.exclusiveMaximum);
      if(schema.multipleOf!==undefined&&Math.abs(value/schema.multipleOf-Math.round(value/schema.multipleOf))>1e-9)add('Must be a multiple of '+schema.multipleOf);
    }
    if(Array.isArray(value)) {
      if(schema.minItems!==undefined&&value.length<schema.minItems)add('At least '+schema.minItems+' items required');
      if(schema.maxItems!==undefined&&value.length>schema.maxItems)add('At most '+schema.maxItems+' items allowed');
      if(schema.uniqueItems&&value.some((v,i)=>value.slice(0,i).some(w=>equal(v,w))))add('Items must be unique');
      value.forEach((v,i)=>{const s=schema.prefixItems?.[i]??schema.items;if(s!==undefined){seen.add(i);errors.push(...check(s,v,path+'/'+i));}});
      if(own(schema,'contains')){
        let n=0;
        value.forEach((v,i)=>{if(!check(schema.contains,v,path+'/'+i).length){seen.add(i);n++;}});
        if(n<(schema.minContains??1))add('At least '+(schema.minContains??1)+' items must match contains');
        if(n>schema.maxContains)add('At most '+schema.maxContains+' items may match contains');
      }
    }
    if(value&&typeof value==='object'&&!Array.isArray(value)) {
      const keys=Object.keys(value);
      (schema.required||[]).forEach(k=>{if(!own(value,k))errors.push({path:path+'/'+esc(k),message:'Required field is missing'});});
      if(schema.minProperties!==undefined&&keys.length<schema.minProperties)add('At least '+schema.minProperties+' entries required');
      if(schema.maxProperties!==undefined&&keys.length>schema.maxProperties)add('At most '+schema.maxProperties+' entries allowed');
      keys.forEach(k=>{const p=path+'/'+esc(k);if(own(schema,"propertyNames"))errors.push(...check(schema.propertyNames,k,p));
        let matched=false;
        if(own(schema.properties,k)){matched=true;errors.push(...check(schema.properties[k],value[k],p));}
        for(const [pattern,rule]of Object.entries(schema.patternProperties||{})){try{if(new RegExp(pattern,'u').test(k)){matched=true;errors.push(...check(rule,value[k],p));}}catch{add('Invalid patternProperties regular expression: '+pattern);}}
        if(matched||own(schema,'additionalProperties'))seen.add(k);
        if(!matched){if(schema.additionalProperties===false)errors.push({path:p,message:'Undeclared field is not allowed'});
          else if(schema.additionalProperties&&typeof schema.additionalProperties==='object')errors.push(...check(schema.additionalProperties,value[k],p));}
      });
      for(const [trigger,required] of Object.entries(schema.dependentRequired||{}))if(own(value,trigger)){
        for(const name of required)if(!own(value,name))errors.push({path:path+'/'+esc(name),message:'Required when '+trigger+' is present'});
      }
      for(const [trigger,s] of Object.entries(schema.dependentSchemas||{}))if(own(value,trigger))errors.push(...branch(s));
    }
    for(const s of schema.allOf||[])errors.push(...branch(s));
    if(schema.anyOf&&!schema.anyOf.filter(s=>!branch(s).length).length)add('Must match at least one variant');
    if(schema.oneOf){const n=schema.oneOf.filter(s=>!branch(s).length).length;if(n!==1)add('Must match exactly one variant (matched '+n+')');}
    if(own(schema,'not')&&!check(schema.not).length)add('Value matches a forbidden rule');
    if(own(schema,'if')){const s=!branch(schema.if).length?schema.then:schema.else;if(s!==undefined)errors.push(...branch(s));}
    if(value&&typeof value==='object'){
      const array=Array.isArray(value),rule=array?schema.unevaluatedItems:schema.unevaluatedProperties;
      if(rule!==undefined)for(const [name,v] of Object.entries(value)){
        const key=array?+name:name;
        if(!seen.has(key)){errors.push(...check(rule,v,path+'/'+esc(name)));seen.add(key);}
      }
    }
    for(const k of seen)evaluated.add(k);
    return errors;
  }
  function deref(reg,doc,schema,seen=new Set()) {
    if(typeof schema?.$ref!=='string')return {schema,doc};
    const r=resolve(reg,doc,schema.$ref);if(seen.has(r.key))throw Error('Reference alias cycle: '+r.key);seen.add(r.key);
    const result=deref(reg,r.doc,r.schema,seen);const sibling={...schema};delete sibling.$ref;
    return {doc:result.doc,schema:{...result.schema,...sibling}};
  }
  function variantIndex(reg,doc,s,value) {
    const variants=s.oneOf||s.anyOf||[];let best=0,score=Infinity;
    variants.forEach((v,i)=>{const r=deref(reg,doc,v);let n=validate(reg,doc,v,value).length;
      for(const [k,f] of Object.entries(r.schema.properties||{}))if(own(f,'const')&&own(value,k)&&!equal(value[k],f.const))n+=100;
      if(n<score){score=n;best=i;}});return best;
  }
  function effective(reg,doc,schema,value,choice) {
    let r=deref(reg,doc,schema), s=clone(r.schema), d=r.doc, variants=s.oneOf||s.anyOf;
    if(variants) {const i=choice??variantIndex(reg,d,s,value), selected=effective(reg,d,variants[i],value);s=combineVariant(s,selected.schema);d=selected.doc;delete s.oneOf;delete s.anyOf;}
    const merge=x=>{if(!x)return;const r=effective(reg,d,x,value);s={...s,...r.schema,properties:{...s.properties,...r.schema.properties},required:[...new Set([...(s.required||[]),...(r.schema.required||[])])]};};
    const rules=s.allOf||[];delete s.allOf;for(const rule of rules)merge(rule);
    for(const [trigger,rule] of Object.entries(s.dependentSchemas||{}))if(own(value,trigger))merge(rule);
    for(const [trigger,names] of Object.entries(s.dependentRequired||{}))if(own(value,trigger))s.required=[...new Set([...(s.required||[]),...names])];
    if(own(s,'if')){const condition=s.if, yes=s.then, no=s.else;delete s.if;merge(validate(reg,d,condition,value).length?no:yes);}
    return {schema:s,doc:d,variants};
  }
  function combineVariant(base,variant){
    const merged={...base,...variant};
    if(base.properties||variant?.properties)merged.properties={...base.properties,...variant?.properties};
    if(base.required||variant?.required)merged.required=[...new Set([...(base.required||[]),...(variant?.required||[])])];
    return merged;
  }
  function seedVariant(reg,doc,base,variant,seen=new Set()){
    const common={...base};delete common.oneOf;delete common.anyOf;
    if(!common.required?.length||variant?.$ref)return seed(reg,doc,variant,seen);
    return seed(reg,doc,combineVariant(common,variant),seen);
  }
  function seed(reg,doc,schema,seen=new Set()) {
    if(schema?.$ref){const r=resolve(reg,doc,schema.$ref);if(seen.has(r.key))return undefined;seen=new Set(seen);seen.add(r.key);return seed(reg,r.doc,r.schema,seen);}
    if(own(schema,'default'))return clone(schema.default);if(own(schema,'const'))return clone(schema.const);if(schema.enum)return clone(schema.enum[0]);
    if(schema.oneOf||schema.anyOf)return seedVariant(reg,doc,schema,(schema.oneOf||schema.anyOf)[0],seen);
    const t=[].concat(schema.type||'string')[0];if(t==='null')return null;if(t==='boolean')return false;
    if(t==='number'||t==='integer'){let n=schema.minimum??0;if(schema.not?.const===n)n++;return n;}
    if(t==='array')return Array.from({length:Math.min(schema.minItems||0,100)},(_,i)=>seed(reg,doc,schema.prefixItems?.[i]??schema.items??{},seen)??null);
    if(t==='object'||schema.properties) {const out={};for(const k of schema.required||[]){if(!own(schema.properties,k))continue;const v=seed(reg,doc,schema.properties[k],seen);if(v!==undefined)Object.defineProperty(out,k,{value:v,writable:true,enumerable:true,configurable:true});}return out;}
    return '';
  }
  function index(reg) {
    const nodes=[], byKey=new Map(), edges=[];
    function walk(doc,s,path) {
      if(s==null)return;
      if([].concat(s.type).includes('object')||s.properties||s.oneOf||s.anyOf||s.allOf||path===''||(!s.$ref&&/^\/(\$defs|definitions)\/[^/]+$/.test(path))) {const key=doc+'#'+path;const token=path.split('/').pop();const name=s.title||s.properties?.kind?.const||unesc(token||doc.replace('.schema.json',''));const node={key,doc,path,schema:s,name:String(name)};nodes.push(node);byKey.set(key,node);}
      children(s,(v,p)=>walk(doc,v,p),path);
    }
    Object.entries(reg).forEach(([doc,s])=>walk(doc,s,''));
    function links(source,doc,s,path,label,seen=new Set()) {
      if(!s||typeof s!=='object')return;
      if(typeof s.$ref==='string') {try{const r=resolve(reg,doc,s.$ref);if(seen.has(r.key))return;seen=new Set(seen);seen.add(r.key);if(byKey.has(r.key))edges.push({from:source.key,to:r.key,label});else links(source,r.doc,r.schema,r.path,label,seen);}catch{}return;}
      const key=doc+'#'+path;if(key!==source.key&&byKey.has(key)){edges.push({from:source.key,to:key,label});return;}
      children(s,(v,p,k,name)=>{
        if(k==='$defs'||k==='definitions')return;
        const text=k==='properties'?name:k==='items'?label+'[]':k==='additionalProperties'?'{key}':lists.includes(k)?k+' '+(name+1):k+(name===undefined?'':' '+name);
        links(source,doc,v,p,text,seen);
      },path);
    }
    nodes.forEach(n=>links(n,n.doc,n.schema,n.path,''));return {nodes,edges,byKey};
  }
  function dataNodes(reg,doc,schema,value) {
    const nodes=[],edges=[];
    function walk(d,s,v,p,parent,label) {if(!v||typeof v!=='object')return;let eff;try{eff=effective(reg,d,s,v);}catch{eff={doc:d,schema:{}};}
      const name=Array.isArray(v)?(label||'Root')+' ['+v.length+']':v.name||v.id||v.kind||label||'Root';nodes.push({key:p,path:p,name:String(name),value:v,schema:s,doc:d,effective:eff});if(parent!==null)edges.push({from:parent,to:p,label});
      Object.entries(v).forEach(([k,child])=>walk(eff.doc,Array.isArray(v)?eff.schema.prefixItems?.[k]??eff.schema.items??{}:propertyRule(eff.schema,k),child,p+'/'+esc(k),p,k));
    }walk(doc,schema,value,'',null,'Root');return {nodes,edges};
  }
  function propertyRule(s,k){
    if(own(s.properties,k))return s.properties[k];
    for(const [pattern,rule] of Object.entries(s.patternProperties||{}))try{if(new RegExp(pattern,'u').test(k))return rule;}catch{}
    return s.additionalProperties??true;
  }
  const pointer=path=>'#'+encodeURI(path).replace(/#/g,'%23').replace(/\?/g,'%3F');
  function ruleIssues(s){
    const problems=[];
    if(own(s,'enum')&&(!Array.isArray(s.enum)||!s.enum.length))problems.push('enum needs at least one value.');
    if(own(s,'type')&&(![].concat(s.type).length||new Set([].concat(s.type)).size!==[].concat(s.type).length))problems.push('type needs unique type names.');
    for(const k of ['minLength','maxLength','minItems','maxItems','minContains','maxContains','minProperties','maxProperties'])
      if(own(s,k)&&(!Number.isInteger(s[k])||s[k]<0))problems.push(k+' must be a non-negative integer.');
    for(const k of ['minimum','maximum','exclusiveMinimum','exclusiveMaximum','multipleOf'])
      if(own(s,k)&&!Number.isFinite(s[k]))problems.push(k+' must be a number.');
    if(s.multipleOf<=0)problems.push('multipleOf must be positive.');
    for(const k of ['deprecated','readOnly','writeOnly','uniqueItems'])if(own(s,k)&&typeof s[k]!=='boolean')problems.push(k+' must be boolean.');
    for(const k of ['title','description','$comment','pattern','format'])if(own(s,k)&&typeof s[k]!=='string')problems.push(k+' must be text.');
    if(own(s,'examples')&&!Array.isArray(s.examples))problems.push('examples must be an array.');
    if(own(s,'dependentRequired')){
      if(typeOf(s.dependentRequired)!=='object')problems.push('dependentRequired must be an object.');
      else for(const names of Object.values(s.dependentRequired))if(!Array.isArray(names)||names.some(k=>typeof k!=='string')||new Set(names).size!==names.length)problems.push('Each dependency needs a list of unique field names.');
    }
    for(const pattern of Object.keys(s.patternProperties||{}))try{new RegExp(pattern,'u');}catch{problems.push('Invalid key pattern '+pattern);}
    return problems;
  }
  const api={seedVariant,pointer,ruleIssues,settings,formats,maps,lists,singles,walk,children,propertyRule,own,clone,esc,unesc,at,put,remove,equal,typeOf,isType,resolve,validate,deref,effective,seed,index,dataNodes,variantIndex};
  if(typeof module!=='undefined')module.exports=api;root.SchemaCore=api;
})(typeof window!=='undefined'?window:globalThis);

