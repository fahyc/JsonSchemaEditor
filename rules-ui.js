/* A visual edit is a single transaction, including changes to nested branches. */
const RuleEditor=(()=>{
  const input=(label,key,kind='text')=>`<label class="field-label">${h(label)}<input data-rule="${key}" type="${kind==='number'?'number':'text'}" step="any" placeholder="${kind==='json'?'JSON value':'Unspecified'}" data-kind="${kind}"></label>`;
  const numbers=keys=>keys.map(k=>input(k.replace(/([A-Z])/g,' $1').replace(/^min /,'Minimum ').replace(/^max /,'Maximum ').replace(/^./,c=>c.toUpperCase()),k,'number')).join('');
  const flags=keys=>keys.map(k=>`<label class="toggle"><input type="checkbox" data-rule="${k}"> ${k}</label>`).join('');
  const options=names=>names.map(n=>`<option>${h(n)}</option>`).join('');
  function open(doc,base){
    const original=state.schemas,reg=C.clone(original),marks=C.clone(state.graphMarks);
    let trail=[{path:base,tab:'General'}],s,path,tab;
    const current=()=>trail.at(-1);
    const set=(key,v)=>{if(v===undefined)delete s[key];else C.put(s,'/'+C.esc(key),v);};
    function fail(e){$('#rule-feedback').textContent=e.message;}
    function action(el,fn){
      el.onclick=()=>{try{if(!read())return;fn();draw();}catch(e){fail(e);}};
    }
    function read(){
      if(typeof s==='boolean')return true;
      for(const el of $$('#rule-form [data-rule]')){
        const k=el.dataset.rule,v=el.value;
        if(el.validity.badInput){fail(Error('Check '+k));el.focus();return false;}
        if(el.dataset.changed!=='true')continue;
        try{
          if(el.type==='checkbox')set(k,el.checked||undefined);
          else if(k==='type'){
            if(v!=='mixed'){
              if(v==='object'&&!s.type&&!s.properties&&!C.settings.standards&&!C.own(s,'additionalProperties')&&!C.own(s,'unevaluatedProperties'))s.additionalProperties=false;
              set(k,v||undefined);
            }
          }else set(k,v===''?undefined:el.dataset.kind==='json'?JSON.parse(v):el.type==='number'?Number(v):v);
        }catch{fail(Error('Enter a JSON value for '+k+', including quotes for strings.'));el.focus();return false;}
      }
      const issue=C.ruleIssues(s)[0];
      if(issue){fail(Error(issue));return false;}
      if(s.pattern)try{new RegExp(s.pattern,'u');}catch(e){fail(e);return false;}
      return true;
    }
    function branch(k,key){
      const v=key===undefined?s[k]:s[k][key],list=C.lists.includes(k);
      const suffix='/'+k+(key===undefined?'':'/'+C.esc(key));
      return `<div class="branch-row"><span><b>${h(key===undefined?k:list?k+' '+(key+1):key)}</b> <small>${h(v?.title||typeLabel(v))}</small></span>
        ${k==='properties'?`<label class="toggle"><input type="checkbox" data-required="${h(key)}" ${s.required?.includes(key)?'checked':''}>Required</label>`:''}
        ${list?`<button data-up="${suffix}" ${key===0?'disabled':''} title="Move up">↑</button>`:''}
        <button data-child="${h(suffix)}">Edit ↗</button><button data-drop="${h(suffix)}" title="Remove ${h(key??k)}">×</button></div>`;
    }
    const single=k=>C.own(s,k)?branch(k):`<button data-add="${k}">＋ ${k}</button>`;
    const list=k=>`<div class="rule-box"><div class="section-heading"><b>${k}</b><button data-add="${k}">＋ Add ${k==='prefixItems'?'position':'branch'}</button></div>${(s[k]||[]).map((_,i)=>branch(k,i)).join('')}</div>`;
    function map(k,label){
      return `<div class="rule-box"><b>${k}</b>${Object.keys(s[k]||{}).map(name=>branch(k,name)).join('')}
        <div class="inline-actions"><input aria-label="${label}" placeholder="${label}"><button data-add="${k}">＋ Add</button></div></div>`;
    }
    const panes={
      General:()=>`<div class="tool-grid"><label class="field-label">Type<select data-rule="type"><option value="">Any</option>${Array.isArray(s.type)?'<option value="mixed">'+h(s.type.join(' | '))+'</option>':''}${options(['object','array','string','integer','number','boolean','null'])}</select></label>
        ${input('Reference · $ref','$ref')}${input('Constant · JSON','const','json')}${input('Enum · JSON array','enum','json')}</div>
        <section data-types="string"><h3>Strings</h3><div class="tool-grid">${numbers(['minLength','maxLength'])}
        ${C.settings.formats?`<label class="field-label">Format<select data-rule="format"><option value="">None</option>${options([...new Set([...Object.keys(C.formats),...(s.format?[s.format]:[])])])}</select></label>`:''}</div>
        <div class="rule-box">${input('Pattern · JavaScript regex, Unicode mode','pattern')}<label class="field-label">Test strings · one per line<textarea id="pattern-tests" rows="3" placeholder="Enter examples"></textarea></label><div id="pattern-results" aria-live="polite"></div></div>
        </section><section data-types="integer number"><h3>Numbers</h3><div class="tool-grid">${numbers(['minimum','maximum','exclusiveMinimum','exclusiveMaximum','multipleOf'])}</div></section>`,
      Object:()=>`<div class="tool-grid">${numbers(['minProperties','maxProperties'])}</div>
        ${map('properties','Field name')}<div class="rule-box"><b>Required when present · dependentRequired</b>
        ${Object.entries(s.dependentRequired||{}).flatMap(([name,keys])=>keys.map(k=>`<div class="branch-row"><span>${h(name)} → ${h(k)}</span><button data-trigger="${h(name)}" data-key="${h(k)}">×</button></div>`)).join('')}
        <div class="inline-actions"><input id="dep-trigger" placeholder="If present"><input id="dep-key" placeholder="Require field"><button id="dep-add">＋ Add</button></div></div>
        ${map('dependentSchemas','Trigger field')}${map('patternProperties','Key regex')}<div class="rule-box">${['propertyNames','additionalProperties','unevaluatedProperties'].map(single).join(' ')}</div>`,
      Array:()=>`<div class="tool-grid">${numbers(['minItems','maxItems'])}${flags(['uniqueItems'])}</div>
        <div class="rule-box">${single('items')}${single('unevaluatedItems')}</div>${list('prefixItems')}
        <div class="rule-box">${single('contains')}<div class="tool-grid">${numbers(['minContains','maxContains'])}</div></div>`,
      Variants:()=>`<p class="hint">Exactly one, at least one, or every branch must match. Edit branches to define their fields or references.</p>
        <div data-types="object" class="rule-box"><b>Add tagged variant · oneOf</b>${s.additionalProperties===false?'<p class="hint">Adding a tag moves object closure to unevaluatedProperties so common and variant fields can coexist.</p>':''}<div class="inline-actions"><input id="tag-name" value="kind" aria-label="Discriminator field"><input id="tag-value" placeholder="Tag value"><button id="tag-add">＋ Add variant</button></div></div>
        ${list('oneOf')}${list('anyOf')}${list('allOf')}${single('not')}`,
      Conditions:()=>`<div data-types="object" class="rule-box"><b>New condition</b><p class="hint">Adds an independent if / then rule under allOf. Open the branch to customize it or add an else rule.</p>
        <div class="tool-grid"><input id="if-name" placeholder="Field name"><select id="if-op" aria-label="Condition">${options(['equals','is present','matches pattern'])}</select><input id="if-value" placeholder="Value or pattern"><input id="then-name" placeholder="Then require field"><input id="else-name" placeholder="Else require (optional)"><button id="condition-add">＋ Add condition</button></div></div>
        <div class="rule-box">${['if','then','else'].map(single).join(' ')}</div>${list('allOf')}`,
      Annotations:()=>`<div class="tool-grid">${input('Title','title')}${input('Default · JSON','default','json')}</div>
        <label class="field-label">Description<textarea data-rule="description" rows="3"></textarea></label>
        <label class="field-label">Comment · $comment<textarea data-rule="$comment" rows="2"></textarea></label>
        <label class="field-label">Examples · JSON array<textarea data-rule="examples" data-kind="json" rows="4"></textarea></label>
        <div class="inline-actions">${flags(['deprecated','readOnly','writeOnly'])}</div>`
    };
    function filterRules(){
      const choice=$('[data-rule="type"]')?.value;
      const type=choice===undefined||choice==='mixed'?s.type:choice;
      const types=[].concat(type||[]);
      $('.rule-tabs').hidden=typeof s==='boolean';
      for(const el of $$('#rule-form [data-types]')){
        el.hidden=types.length>0&&!el.dataset.types.split(' ').some(t=>types.includes(t));
      }
    }
    function draw(){
      ({path,tab}=current());s=C.at(reg[doc],path);
      openSmall('Visual rules',`<div id="rule-form"><div class="breadcrumb">${trail.map((t,i)=>`<button data-trail="${i}">${h(t.path.slice(trail[i-1]?.path.length||0)||doc)}</button>`).join(' / ')}</div>
        <div class="rule-tabs">${Object.keys(panes).map(k=>`<button data-tab="${k}" ${k==="Object"||k==="Array"?'data-types="'+k.toLowerCase()+'"':""} ${typeof s==='boolean'?'disabled':''} class="${k===tab?'active':''}">${k}</button>`).join('')}</div>
        <div class="rule-content"><label class="toggle">Schema<select id="rule-mode"><option value="object">Use rules</option><option value="true">Allow any value</option><option value="false">Forbid all values</option></select></label>
        ${typeof s==='boolean'?'':panes[tab]()}</div><div class="modal-actions"><span class="error-text" id="rule-feedback" role="alert"></span><button id="rule-cancel">Cancel</button>${trail.length>1?'<button id="rule-back">Back</button>':''}<button id="rule-apply" class="primary">Apply all</button></div></div>`);
      $('#small-dialog').scrollTop=0;
      $('#rule-cancel').onclick=closeSmall;
      $('#rule-mode').value=typeof s==='boolean'?String(s):'object';
      $('#rule-mode').onchange=e=>{
        const value=e.target.value;
        if(typeof s==='object'&&Object.keys(s).length&&!confirm('Replace the rules at this location with a boolean schema?')){draw();return;}
        try{Maintenance.shiftBranch(reg,doc,path,'','replace',marks);}catch(e){draw();fail(e);return;}
        const next=value==='object'?{}:value==='true';
        if(path)C.put(reg[doc],path,next);else reg[doc]=next;draw();
      };
      for(const el of $$('#rule-form [data-rule]')){
        const key=el.dataset.rule,v=s[key];
        if(el.type==='checkbox')el.checked=!!v;
        else el.value=v===undefined?'':el.dataset.kind==='json'?JSON.stringify(v):key==='type'&&Array.isArray(v)?'mixed':v;
        el.oninput=()=>{el.dataset.changed='true';};
      }
      filterRules();
      const typeSelector=$('[data-rule="type"]');
      if(typeSelector)typeSelector.onchange=filterRules;
      if($('#pattern-tests')){
        const test=()=>{
          const output=$('#pattern-results');
          try{
            const regex=new RegExp($('[data-rule="pattern"]').value,'u');
            output.innerHTML=$('#pattern-tests').value.split('\n').map(v=>regex.test(v)?`<div class="success">✓ ${h(v)}</div>`:`<div class="error-text">× ${h(v)}</div>`).join('');
          }catch(e){output.textContent=e.message;}
        };
        $('#pattern-tests').oninput=test;$('[data-rule="pattern"]').addEventListener('input',test);
      }
      const each=(attr,fn)=>$$(`#rule-form [data-${attr}]`).forEach(el=>action(el,()=>fn(el.getAttribute('data-'+attr),el)));
      each('tab',k=>current().tab=k);
      each('trail',i=>trail.splice(+i+1));
      if($('#rule-back'))action($('#rule-back'),()=>trail.pop());
      each('child',suffix=>trail.push({path:path+suffix,tab:'General'}));
      each('up',suffix=>{
        const [,k,i]=suffix.split('/');
        Maintenance.shiftBranch(reg,doc,path,suffix,'up',marks);
        [s[k][i],s[k][i-1]]=[s[k][i-1],s[k][i]];
      });
      for(const el of $$('#rule-form [data-required]'))el.onchange=()=>{
        const k=el.dataset.required;
        s.required=el.checked?[...new Set([...(s.required||[]),k])]:(s.required||[]).filter(n=>n!==k);
      };
      each('drop',suffix=>{
        const [,k,name]=suffix.split('/');
        Maintenance.shiftBranch(reg,doc,path,suffix,'drop',marks);
        C.remove(s,suffix);
        if(name!==undefined&&!Object.keys(s[k]).length)delete s[k];
        if(k==='properties'&&s.required)s.required=s.required.filter(n=>n!==C.unesc(name));
      });
      each('add',(k,el)=>{
        let suffix='/'+k;
        if(C.lists.includes(k)){s[k]??=[];s[k].push({});suffix='/'+k+'/'+(s[k].length-1);}
        else if(C.maps.includes(k)){
          const name=el.previousElementSibling.value;
          if(!name||C.own(s[k],name))throw Error('Enter a new, unique name.');
          if(k==='patternProperties')new RegExp(name,'u');
          s[k]??={};suffix+='/'+C.esc(name);C.put(s,suffix,{});
        }else s[k]={};
        trail.push({path:path+suffix,tab:'General'});
      });
      each('trigger',(k,el)=>{
        const keys=s.dependentRequired[k].filter(n=>n!==el.dataset.key);
        if(keys.length)s.dependentRequired[k]=keys;else delete s.dependentRequired[k];
      });
      if($('#dep-add'))action($('#dep-add'),()=>{
        const k=$('#dep-trigger').value,v=$('#dep-key').value;
        if(!k||!v)throw Error('Enter both field names.');
        s.dependentRequired??={};const list=C.own(s.dependentRequired,k)?s.dependentRequired[k]:[];
        C.put(s.dependentRequired,'/'+C.esc(k),[...new Set([...list,v])]);
      });
      if($('#tag-add'))action($('#tag-add'),()=>{
        const k=$('#tag-name').value,v=$('#tag-value').value;
        if(!k||!v||s.oneOf?.some(x=>x.properties?.[k]?.const===v))throw Error('Enter a field name and a unique tag.');
        if(s.type&&![].concat(s.type).includes('object'))throw Error('Set the type to Object or Any in General before adding an object variant.');
        if(s.additionalProperties===false){
          if(C.own(s,'unevaluatedProperties')&&s.unevaluatedProperties!==false)throw Error('Review the existing unevaluatedProperties rule first.');
          delete s.additionalProperties;s.unevaluatedProperties=false;
        }
        (s.oneOf??=[]).push({type:'object',title:v,properties:{[k]:{const:v}},required:[k]});
      });
      if($('#condition-add'))action($('#condition-add'),()=>{
        const k=$('#if-name').value,v=$('#if-value').value,yes=$('#then-name').value,no=$('#else-name').value;
        if(!k||!yes)throw Error('Enter the condition field and the required field.');
        let literal=v;try{literal=JSON.parse(v);}catch{}
        const op=$('#if-op').value,rule={if:{required:[k]},then:{required:[yes]}};
        if(op!=='is present')rule.if.properties={[k]:op==='equals'?{const:literal}:{type:'string',pattern:v}};
        if(no)rule.else={required:[no]};
        assertSchema(rule);(s.allOf??=[]).push(rule);
      });
      $('#rule-apply').onclick=()=>{
        try{
          if(!read())return;
          if(state.schemas!==original)throw Error('Workspace changed. Reopen visual rules.');
          assertSchema(reg[doc]);
          if(change(()=>{state.schemas=reg;if(marks)state.graphMarks=marks;})){closeSmall();refreshEditor();}
        }catch(e){fail(e);}
      };
    }
    draw();
  }
  return {open};
})();
