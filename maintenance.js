(function(root){
  'use strict';
  const C=typeof module==='object'?require('./core.js'):root.SchemaCore;
  const within=(p,base)=>p===base||p.startsWith(base+'/');
  const definition=p=>/^\/(?:\$defs|definitions)\/[^/]*$/.test(p);
  const link=(from,to,path)=>(from===to?'':to)+C.pointer(path);
  function references(reg){
    const result=[];
    for(const [doc,root]of Object.entries(reg))C.walk(root,(s,path)=>{
      if(typeof s?.$ref!=='string')return;
      try{result.push({doc,path,s,target:C.resolve(reg,doc,s.$ref)});}
      catch(error){result.push({doc,path,s,error:error.message});}
    });
    return result;
  }
  function portable(s){
    C.walk(s,(v,p)=>{
      if((p&&v?.$id)||v?.$anchor||v?.$dynamicRef||v?.$dynamicAnchor)throw Error('Nested IDs, anchors and dynamic references cannot be safely relocated.');
    });
  }
  function relocate(reg,doc,path,to,name){
    const next=C.clone(reg),source=C.at(next[doc],path),dest=next[to];
    if(!path||source===undefined||!dest||typeof dest!=='object')throw Error('Choose a nested schema and a destination object.');
    if(!name.trim()||C.own(dest.$defs,name))throw Error('Enter an unused definition name.');
    if(source?.$id)throw Error('Cannot relocate a schema resource with its own ID.');
    portable(next[doc]);portable(dest);
    const moved=(d,p)=>d===doc&&within(p,path),base='/$defs/'+C.esc(name);
    for(const {doc:file,path:p,s,target,error}of references(next)){
      const inside=moved(file,p);
      if(error){if(inside)throw Error(error);continue;}
      if(moved(target.doc,target.path))s.$ref=link(inside?to:file,to,base+target.path.slice(path.length));
      else if(inside&&to!==doc)s.$ref=link(to,target.doc,target.path);
    }
    if(definition(path))C.remove(next[doc],path);
    else C.put(next[doc],path,{$ref:link(doc,to,base)});
    dest.$defs??={};C.put(dest,base,source);
    return {schemas:next,doc:to,path:base};
  }
  function bundle(reg,doc){
    const out=C.clone(reg[doc]);
    if(typeof out==='boolean')return out;
    const seen=new Map([[doc,'']]),pending=[[doc,out]],names=new Set(Object.keys(out.$defs||{}));
    for(const [file,copy]of pending){
      portable(copy);
      if(file!==doc){delete copy.$id;delete copy.$schema;}
      C.walk(copy,s=>{
        if(typeof s?.$ref!=='string')return;
        const target=C.resolve(reg,file,s.$ref);
        if(!seen.has(target.doc)){
          const base=target.doc.replace(/(?:\.schema)?\.json$/i,'')||'schema';
          let name=base,n=2;while(names.has(name))name=base+n++;
          const path='/$defs/'+C.esc(name),external=C.clone(reg[target.doc]);
          names.add(name);seen.set(target.doc,path);pending.push([target.doc,external]);
        }
        s.$ref=C.pointer(seen.get(target.doc)+target.path);
      });
    }
    for(const [file,copy] of pending.slice(1)){out.$defs??={};C.put(out,seen.get(file),copy);}
    return out;
  }
  function reorder(s,from,to){
    const entries=Object.entries(s.properties);
    if(!entries[from]||!entries[to])throw Error('Select an existing field.');
    entries.splice(to,0,entries.splice(from,1)[0]);
    const props=Object.fromEntries(entries);
    if(Object.keys(props).some((k,i)=>k!==entries[i][0]))throw Error('Integer keys must remain in numeric order in JavaScript.');
    s.properties=props;
  }
  function unusedDefinitions(reg){
    const reachable=new Set(),usedDefs=new Set(),unused=[];
    function visit(doc,s,p){
      const id=doc+'#'+p;if(reachable.has(id))return;reachable.add(id);
      const prefix=p.match(/^\/(?:\$defs|definitions)\/[^/]*/);
      if(prefix)usedDefs.add(doc+'#'+prefix[0]);
      if(typeof s?.$ref==='string')try{const t=C.resolve(reg,doc,s.$ref);visit(t.doc,t.schema,t.path);}catch{}
      C.children(s,(v,path,k)=>{if(k!=='$defs'&&k!=='definitions')visit(doc,v,path);},p);
    }
    for(const [doc,s]of Object.entries(reg))visit(doc,s,'');
    for(const [doc,s]of Object.entries(reg))C.walk(s,(node,path)=>{
      const key=doc+'#'+path,entry={doc,path,key};
      if(definition(path)&&!usedDefs.has(key))unused.push(entry);
    });
    return unused;
  }
  function inspect(reg){
    const unused=unusedDefinitions(reg),objects=[],refs=references(reg);
    for(const [doc,s]of Object.entries(reg))C.walk(s,(node,path)=>{
      const entry={doc,path,key:doc+'#'+path};
      if(node?.properties&&Object.keys(node.properties).length){
        const copy=C.clone(node);
        C.walk(copy,v=>{
          if(!v||typeof v!=='object')return;
          for(const k of ['$schema','$id','$comment','examples','title','description','default','readOnly','writeOnly','deprecated'])delete v[k];
          if(v.required)v.required.sort();
          if(v.$ref)try{v.$ref=C.resolve(reg,doc,v.$ref).key;}catch{}
        });
        objects.push({...entry,copy,fields:Object.keys(node.properties)});
      }
    });
    const duplicates=[];
    objects.forEach((a,i)=>{
      for(let j=0;j<i;j++){
        const b=objects[j],shared=a.fields.filter(k=>C.own(b.copy.properties,k)).length;
        const score=shared/(a.fields.length+b.fields.length-shared);
        if(score>=.75)duplicates.push({a,b,score,exact:C.equal(a.copy,b.copy)});
      }
    });
    return {refs,unused,duplicates};
  }
  const annotations=['title','description','examples','deprecated','readOnly','writeOnly','default','$comment'];
  function diff(before,after){
    const changes=[];
    function compare(a,b,p,complex=false){
      if(C.equal(a,b))return;
      const add=(path,old,next,impact='review')=>changes.push({path,old,next,impact:complex&&impact!=='annotation'?'review':impact});
      if(C.typeOf(a)!=='object'||C.typeOf(b)!=='object'){add(p,a,b);return;}
      const ambiguous=complex||['not','if','oneOf','anyOf','allOf','then','else','dependentSchemas','unevaluatedProperties'].some(k=>C.own(a,k)||C.own(b,k));
      for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
        const x=C.own(a,k)?a[k]:undefined,y=C.own(b,k)?b[k]:undefined,path=p+'/'+C.esc(k);
        if(C.equal(x,y))continue;
        const classify=impact=>ambiguous?'review':impact;
        if(annotations.includes(k))add(path,x,y,'annotation');
        else if(k==='required'||k==='enum'&&x&&y){
          for(const value of x||[])if(!y?.some(v=>C.equal(value,v)))add(path,value,undefined,classify(k==='enum'?'narrower':'wider'));
          for(const value of y||[])if(!x?.some(v=>C.equal(value,v)))add(path,undefined,value,classify(k==='enum'?'wider':'narrower'));
        }else if(C.maps.includes(k)){
          for(const name of new Set([...Object.keys(x||{}),...Object.keys(y||{})])){
            const left=C.own(x,name)?x[name]:undefined,right=C.own(y,name)?y[name]:undefined,sub=path+'/'+C.esc(name);
            if(left===undefined||right===undefined){
              let result='review';
              if(k==='properties'&&a.additionalProperties===false&&b.additionalProperties===false&&!a.patternProperties&&!b.patternProperties){
                if(left===undefined&&!b.required?.includes(name))result='wider';
                if(right===undefined&&!a.required?.includes(name))result='narrower';
              }
              add(sub,left,right,classify(result));
            }else compare(left,right,sub,ambiguous||k!=='properties');
          }
        }else if(C.singles.includes(k)&&typeof x==='object'&&typeof y==='object')compare(x,y,path,ambiguous||k!=='items');
        else if(C.lists.includes(k)&&x&&y)for(let i=0;i<Math.max(x.length,y.length);i++)compare(x[i],y[i],path+'/'+i,true);
        else{
          let impact='review';
          if(/^(minimum|maximum|exclusiveMinimum|exclusiveMaximum|minLength|maxLength|minItems|maxItems|minProperties|maxProperties)$/.test(k)){
            const min=/min/i.test(k);impact=(x===undefined||y!==undefined&&(min?y>x:y<x))?'narrower':'wider';
          }else if(k==='additionalProperties'&&typeof x!=='object'&&typeof y!=='object')impact=y===false?'narrower':x===false?'wider':'review';
          else if(k==='enum'||k==='const'||k==='pattern'||k==='type'){
            if(x===undefined||x==='number'&&y==='integer')impact='narrower';
            if(y===undefined||x==='integer'&&y==='number')impact='wider';
          }
          add(path,x,y,classify(impact));
        }
      }
    }
    compare(before,after,'');return changes;
  }
  function duplicate(reg,destination,nodes){
    const schemas=C.clone(reg),out=schemas[destination];
    if(!out||typeof out!=='object')throw Error('Choose a destination object schema.');
    out.$defs??={};
    const copies=nodes.map(n=>{
      portable(n.schema);
      const base=n.name+'Copy';
      let name=base,i=2;while(C.own(out.$defs,name))name=base+i++;
      const path='/$defs/'+C.esc(name),copy=typeof n.schema==='boolean'?{allOf:[n.schema]}:C.clone(n.schema);
      delete copy.$id;delete copy.$schema;copy.title=name;
      C.put(out,path,copy);return {n,path,copy};
    });
    for(const {n,copy} of copies)C.walk(copy,s=>{
      if(typeof s?.$ref!=='string')return;
      const t=C.resolve(reg,n.doc,s.$ref);
      const target=copies.filter(c=>c.n.doc===t.doc&&within(t.path,c.n.path)).sort((a,b)=>b.n.path.length-a.n.path.length)[0];
      s.$ref=target?C.pointer(target.path+t.path.slice(target.n.path.length)):link(destination,t.doc,t.path);
    });
    return {schemas,keys:copies.map(c=>destination+'#'+c.path)};
  }
  // Plan all pointer changes against the original array before mutating its indices.
  function shiftBranch(reg,doc,parent,suffix,operation,marks){
    const path=parent+suffix,[,keyword,index]=suffix.split('/'),prefix=parent+'/'+keyword+'/',indexed=C.lists.includes(keyword)&&index!==undefined;
    function shifted(p){
      if(operation==='replace')return p!==path&&within(p,path)?null:p;
      if(operation==='drop'&&within(p,path))return null;
      if(!indexed||!p.startsWith(prefix))return p;
      const token=p.slice(prefix.length).split('/')[0],n=Number(token);
      if(!Number.isInteger(n))return p;
      const next=operation==='drop'?(n>+index?n-1:n):n===+index?n-1:n===index-1?n+1:n;
      return prefix+next+p.slice(prefix.length+token.length);
    }
    const edits=[];
    for(const {s,doc:file,path:source,target} of references(reg)){
      if(target?.doc!==doc||file===doc&&shifted(source)===null)continue;
      const p=shifted(target.path);
      if(p===null)throw Error('Still referenced by '+file+'#'+source+'. Remove the reference first.');
      if(p!==target.path)edits.push([s,s.$ref.split('#')[0]+C.pointer(p)]);
    }
    for(const [s,ref]of edits)s.$ref=ref;
    if(marks){
      const moved=[];
      for(const [key,value]of Object.entries(marks)){
        const item=JSON.parse(key);
        if(item.doc!==doc)continue;
        const p=shifted(item.path);if(p===item.path)continue;
        delete marks[key];if(p!==null)moved.push([JSON.stringify({doc,path:p}),value]);
      }
      for(const [key,value]of moved)marks[key]=value;
    }
  }
  function remapMarks(marks,doc,from,to,nextPath){
    if(!marks)return;
    const moved=[];
    for(const [key,value] of Object.entries(marks)){
      const item=JSON.parse(key);
      if(item.doc===doc&&within(item.path,from)){
        delete marks[key];
        moved.push([JSON.stringify({doc:to,path:nextPath+item.path.slice(from.length)}),value]);
      }
    }
    for(const [key,value]of moved)marks[key]=value;
  }
  const api={shiftBranch,remapMarks,unusedDefinitions,duplicate,references,relocate,bundle,reorder,inspect,diff,definition,within};
  if(typeof module==='object')module.exports=api;else root.Maintenance=api;
})(typeof window==='object'?window:globalThis);
