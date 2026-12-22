const SchemaActions=(()=>{
  const fileOptions=selected=>Object.keys(state.schemas).map(n=>`<option ${n===selected?'selected':''}>${h(n)}</option>`).join('');
  function jump(doc,path){
    closeSmall();
    if(!C.own(state.schemas,doc)||C.at(state.schemas[doc],path)===undefined){notify('This location no longer exists.');return;}
    state.mode='schema';state.activeSchema=doc;$('#search').value='';persist();render();openSchema({doc,path});
  }
  function definitions(){
    const list=[];
    for(const [doc,s]of Object.entries(state.schemas))C.walk(s,(v,path)=>{
      if(Maintenance.definition(path))list.push({doc,path,rule:v});
    });
    openSmall('Definitions',`<p class="hint">Open a definition to find usages, rename it or move it between schemas. Reference aliases are included.</p>
      <input id="defs-query" placeholder="Search by definition or file">
      <div id="defs-list" class="tool-results"></div>`);
    const draw=()=>{
      const term=$('#defs-query').value.toLowerCase();
      $('#defs-list').innerHTML=list.map(({doc,path,rule},i)=>(doc+path).toLowerCase().includes(term)?
        `<button class="picker-item" data-def="${i}">${h(C.unesc(path.split('/').at(-1)))} <span class="badge">${h(typeLabel(rule))}</span><small>${h(doc+'#'+path)}</small></button>`:'').join('')||'<p class="hint">No matching definitions.</p>';
      for(const el of $$('[data-def]'))el.onclick=()=>{const n=list[el.dataset.def];jump(n.doc,n.path);};
    };
    $('#defs-query').oninput=draw;draw();$('#defs-query').focus();
  }
  function usage(doc,path){
    const rows=Maintenance.references(state.schemas).filter(r=>r.target?.doc===doc&&Maintenance.within(r.target.path,path));
    openSmall('Find usages',`<p class="hint">${h(doc+'#'+path)} · ${rows.length} references to this location or its descendants</p>
    ${rows.map((r,i)=>`<button class="picker-item" data-use="${i}">${h(r.doc+'#'+r.path)}<small>${h(r.s.$ref)}</small></button>`).join('')}`);
    for(const el of $$('[data-use]'))el.onclick=()=>{const r=rows[el.dataset.use];jump(r.doc,r.path);};
  }
  function relocate(doc,path){
    const move=Maintenance.definition(path),name=C.unesc(path.split('/').at(-1));
    openSmall(move?'Rename or move definition':'Extract to definition',`<p class="hint">${h(doc+'#'+path)} · ${move?'Move to a new name or file':'Replace the original with a reference'}. References in all open schemas will be updated. Save each changed file.</p>
      <div class="tool-grid"><label class="field-label">Destination<select id="move-file">${fileOptions(doc)}</select></label>
      <label class="field-label">Definition name<input id="move-name" value="${h(name)}"></label></div>
      <div class="modal-actions"><span class="error-text" id="move-error"></span><button class="primary" id="move-apply">${move?'Rename / move':'Extract'}</button></div>`);
    $('#move-name').select();
    $('#move-apply').onclick=()=>{
      try{
        const plan=Maintenance.relocate(state.schemas,doc,path,$('#move-file').value,$('#move-name').value.trim());
        if(change(()=>{Maintenance.remapMarks(state.graphMarks,doc,path,plan.doc,plan.path);
          state.schemas=plan.schemas;state.activeSchema=plan.doc;}))jump(plan.doc,plan.path);
      }catch(e){$('#move-error').textContent=e.message;}
    };
  }
  function inspect(){
    const {refs,unused,duplicates}=Maintenance.inspect(state.schemas),entries=[];
    const item=n=>`<button class="picker-item" data-location="${entries.push(n)-1}">${h(n.key)}</button>`;
    openSmall('Workspace review',`<p class="hint">${refs.length} references across ${Object.keys(state.schemas).length} schemas. Reachability starts from every open root.</p>
      <h3>Unused definitions · ${unused.length}</h3>${unused.map(item).join('')}
      <h3>Similar objects · ${duplicates.length}</h3><p class="hint">Identical rules ignore annotations. Other matches share at least 75% of field names.</p>
      ${duplicates.map(({a,b,score,exact})=>`<div class="rule-box"><span class="badge">${exact?'Identical rules':Math.round(score*100)+'% field overlap'}</span>${item(a)}${item(b)}</div>`).join('')}`);
    for(const el of $$('[data-location]'))el.onclick=()=>{const n=entries[el.dataset.location];jump(n.doc,n.path);};
  }
  function compare(){
    const names=Object.keys(state.schemas);
    openSmall('Compare schema versions',`<div class="tool-grid"><label class="field-label">Before<select id="diff-before">${fileOptions(names.find(n=>n!==state.activeSchema))}</select></label>
      <label class="field-label">After<select id="diff-after">${fileOptions(state.activeSchema)}</select></label></div>
      <p class="hint">Narrower rules can reject older data. Wider rules can let newer data fail the older schema. These are local changes, not a proof of compatibility. Review combined constraints and references.</p>
      <div id="diff-results"></div>`);
    const draw=()=>{
      const a=$('#diff-before').value,b=$('#diff-after').value;
      const changes=Maintenance.diff(state.schemas[a],state.schemas[b]);
      const data=state.data.filter(d=>d.rawText===undefined);
      const validate=(doc,d)=>{
        const issues=C.validate(state.schemas,doc,state.schemas[doc],d.value);
        return issues.length?`${issues.length} issues · ${issues[0].path} ${issues[0].message}`:'Pass';
      };
      const value=v=>v===undefined?'—':h(JSON.stringify(v));
      $('#diff-results').innerHTML=`<h3>${changes.length} changes</h3>${changes.map(c=>`<div class="branch-row"><span><b>${c.old===undefined?'Added':c.next===undefined?'Removed':'Changed'} ${h(c.path||'/')}</b><br><code>${value(c.old)} → ${value(c.next)}</code></span><b class="${c.impact==='narrower'?'error-text':'badge'}">${c.impact}</b></div>`).join('')}
        <h3>Open examples · before → after</h3>${data.map(d=>`<div class="branch-row"><span>${h(d.name)}</span><span>${h(validate(a,d))} → ${h(validate(b,d))}</span></div>`).join('')||'<p class="hint">No open examples.</p>'}`;
    };
    $('#diff-before').onchange=$('#diff-after').onchange=draw;draw();
  }
  function bundle(){
    try{
      const name=state.activeSchema,s=Maintenance.bundle(state.schemas,name);
      openSmall('Self-contained schema',`<p class="hint">External files are copied into $defs. All references are local. The original files stay unchanged.</p>
        <textarea class="json-area" readonly>${h(JSON.stringify(s,null,2))}</textarea>
        <div class="modal-actions"><button id="bundle-save" class="primary">Download bundle</button></div>`);
      $('#bundle-save').onclick=()=>download(name.replace(/(?:\.schema)?\.json$/i,'')+'.bundle.schema.json',s);
    }catch(e){openSmall('Cannot bundle schema',`<p class="error-text">${h(e.message)}</p>`);}
  }
  function attach(doc,path,s){
    const toolbar=$('#schema-tools');
    toolbar.insertAdjacentHTML('beforeend',`<button id="usages">Find usages</button>
      ${path?`<button id="extract">${Maintenance.definition(path)?'Rename / move definition':'Extract to definition'}</button>`:''}
      ${s.$ref&&path?'<button id="inline">Inline reference</button>':''}`);
    $('#usages').onclick=()=>usage(doc,path);
    if($('#extract'))$('#extract').onclick=()=>relocate(doc,path);
    if($('#inline'))$('#inline').onclick=()=>promoteSchemaField(doc,path);
    let from;
    const move=(a,b)=>schemaChange(()=>Maintenance.reorder(s,a,b));
    for(const row of $$('#field-rows .field-row')){
      const i=+row.dataset.field,k=Object.keys(s.properties)[i],fp=path+'/properties/'+C.esc(k);
      const grip=document.createElement('div');
      grip.className='field-order';
      grip.innerHTML=`<span draggable="true" title="Drag to reorder">⠿</span><button title="Move field up" ${i?'':'disabled'}>↑</button><button title="Move field down" ${i+1===Object.keys(s.properties).length?'disabled':''}>↓</button><button class="field-more" title="Field refactoring and usages">•••</button>`;
      const stack=document.createElement('div');row.firstElementChild.before(stack);stack.append(row.children[1],grip);
      grip.children[0].ondragstart=e=>{from=i;e.dataTransfer.setData('text/plain',k);};
      grip.children[0].ondragend=()=>{from=undefined;};
      row.ondragover=e=>{if(from!==undefined){e.preventDefault();row.classList.add('drop-target');}};
      row.ondragleave=()=>row.classList.remove('drop-target');
      row.ondrop=e=>{if(from!==undefined){e.preventDefault();row.classList.remove('drop-target');if(from!==i)move(from,i);from=undefined;}};
      grip.children[1].onclick=()=>move(i,i-1);grip.children[2].onclick=()=>move(i,i+1);
      grip.children[3].onclick=()=>{
        openSmall(k,`<button id="field-usages" class="picker-item">Find usages</button><button id="field-extract" class="picker-item">Extract to definition</button>${s.properties[k]?.$ref?'<button id="field-inline" class="picker-item">Inline reference</button>':''}`);
        $('#field-usages').onclick=()=>usage(doc,fp);$('#field-extract').onclick=()=>relocate(doc,fp);
        if($('#field-inline'))$('#field-inline').onclick=()=>{closeSmall();promoteSchemaField(doc,fp);};
      };
    }
  }
  return {definitions,attach,usage,relocate,jump,inspect,compare,bundle};
})();
