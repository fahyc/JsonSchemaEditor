/* Infer only from observations. No external data or heuristic bounds. */
(function(root){
  'use strict';
  const C=typeof module==='object'?require('./core.js'):root.SchemaCore;
  function infer(samples,{threshold=100,enums=true,formats=false,extract=true,closed=true,existing,title}={}){
    if(!samples.length)throw Error('Choose at least one example.');
    if(!(threshold>0&&threshold<=100))throw Error('Required frequency must be above 0 and at most 100%.');
    const observations=[],groups=new Map(),warnings=[];
    function shape(values,path){
      const types=new Set(values.map(C.typeOf)),out={};
      if(types.has('number')&&values.every(v=>typeof v!=='number'||Number.isInteger(v))){types.delete('number');types.add('integer');}
      out.type=types.size===1?[...types][0]:[...types].sort();
      if(types.has('object')){
        const objects=values.filter(v=>C.typeOf(v)==='object'),fields=new Map(),required=[];
        for(const obj of objects)for(const [name,v] of Object.entries(obj)){
          if(!fields.has(name))fields.set(name,[]);
          fields.get(name).push(v);
        }
        out.properties=Object.fromEntries([...fields].map(([name,seen])=>{
          const p=path+'/properties/'+C.esc(name),isRequired=seen.length*100>=threshold*objects.length;
          if(isRequired)required.push(name);
          const rule=shape(seen,p);
          observations.push({path:p,count:seen.length,total:objects.length,required:isRequired,types:rule.type,choices:rule.enum,format:rule.format});
          return [name,rule];
        }));
        if(required.length)out.required=required;
        if(closed)out.additionalProperties=false;
      }
      if(types.has('array')){
        const items=values.filter(Array.isArray).flat();
        out.items=items.length?shape(items,path+'/items'):{};
      }
      if(formats&&types.has('string')){
        const strings=values.filter(v=>typeof v==='string');
        const format=Object.keys(C.formats).find(k=>k!=='hostname'&&strings.every(v=>C.formats[k](v)));
        if(format)out.format=format;
      }
      if(enums&&!types.has('array')&&!types.has('object')&&!types.has('boolean')){
        const unique=[...new Set(values)];
        if(unique.length>=2&&unique.length<=10&&unique.length*2<=values.length&&unique.filter(v=>v!==null).length>=2)out.enum=unique;
      }
      // Compare complete constraints, including any array or string alternatives.
      if(extract&&path&&out.properties&&Object.keys(out.properties).length){
        const signature=JSON.stringify({...out,required:out.required?.slice().sort()},(key,v)=>
          C.typeOf(v)==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
        if(!groups.has(signature))groups.set(signature,[]);
        groups.get(signature).push(out);
      }
      return out;
    }
    const inferred=shape(samples,'');
    function merge(target,source,p){
      if(!target||typeof target!=='object'||C.own(target,'$ref')||target.oneOf||target.anyOf){
        warnings.push((p||'/')+' · kept existing branch');return;
      }
      if(source.properties&&(target.properties||!target.type||[].concat(target.type).includes('object'))){
        target.properties??={};
        for(const [k,v]of Object.entries(source.properties)){
          const path='/'+C.esc(k);
          if(C.own(target.properties,k))merge(target.properties[k],v,p+path);
          else{
            C.put(target.properties,path,v);
            if(source.required?.includes(k)&&!target.required?.includes(k))(target.required??=[]).push(k);
          }
        }
      }else if(source.items&&(!target.type||[].concat(target.type).includes('array'))){
        if(!C.own(target,'items'))target.items=source.items;
        else merge(target.items,source.items,p+'/items');
      }else if(source.properties||source.items||!C.equal(target.type,source.type))warnings.push((p||'/')+' · kept existing type');
    }
    let schema;
    if(existing!==undefined){
      if(!existing||typeof existing!=='object')throw Error('Select an object or array schema to merge.');
      schema=C.clone(existing);merge(schema,inferred,'');
    }else schema={$schema:'https://json-schema.org/draft/2020-12/schema',...(title?{title}:{}),...inferred};
    // Process parents first. A child repeated only inside an extracted parent needs no separate definition.
    const byNode=new Map();
    for(const group of groups.values())for(const node of group)byNode.set(node,group);
    const retained=new Map(),owners=new Map();
    C.walk(schema,(node,p)=>{if(byNode.has(node)){
      retained.set(node,p);
      const i=p.lastIndexOf('/');
      owners.set(node,{container:C.at(schema,p.slice(0,i)),key:p.slice(i)});
    }});
    const used=new Set(Object.keys(schema.$defs||{}));
    for(const group of [...groups.values()].reverse()){
      const entries=group.filter(n=>retained.has(n));
      if(entries.length<2)continue;
      const p=retained.get(entries[0]),base=C.unesc(p.replace(/(\/items)+$/,'').split('/').at(-1)||'Item')||'Item';
      let i=2,name=base[0].toUpperCase()+base.slice(1),prefix=name;
      while(used.has(name))name=prefix+i++;
      used.add(name);schema.$defs??={};
      C.put(schema.$defs,'/'+C.esc(name),entries[0]);
      for(const node of entries){
        if(node!==entries[0])C.walk(node,child=>{retained.delete(child);});
        const {container,key}=owners.get(node);C.put(container,key,{$ref:C.pointer('/$defs/'+C.esc(name))});
      }
    }
    return {schema,observations,warnings};
  }
  const api={infer};if(typeof module==='object')module.exports=api;else root.SchemaInference=api;
})(typeof window==='object'?window:globalThis);
