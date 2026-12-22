/* Workspace commands. No notes, bookmarks or preferences become schema keywords. */
const Workbench=(()=>{
  let split=false;
  function preferences(){
    openSmall('Authoring preferences',`<p class="hint">Draft 2020-12 · saved in this browser workspace</p>
      <div class="rule-box"><label class="toggle"><input id="standards" type="checkbox" ${C.settings.standards?'checked':''}>Standards mode for new objects</label>
      <p class="hint">Leave additionalProperties unspecified for new objects. When off, new objects explicitly reject extra keys. Existing schemas keep their own rules.</p></div>
      <div class="rule-box"><label class="toggle"><input id="special-formats" type="checkbox" ${C.settings.formats?'checked':''}>Show, infer and validate special string formats</label>
      <p class="hint">Enable practical checks for ${Object.keys(C.formats).join(', ')}. When off, format annotations are preserved without validation.</p></div>
      <div class="modal-actions"><button class="primary" id="preferences-save">Save preferences</button></div>`);
    $('#preferences-save').onclick=()=>{
      C.settings.standards=$('#standards').checked;C.settings.formats=$('#special-formats').checked;
      try{localStorage.setItem(STORE+'.preferences',JSON.stringify(C.settings));}catch{notify('Preferences available for this session only.');}
      closeSmall();render();refreshEditor();
    };
  }
  function stats(){
    const name=state.activeSchema,s=state.schemas[name];
    let fields=0,refs=0,depth=0,branches=0,definitions=0,schemas=0;
    function visit(v,d){
      depth=Math.max(depth,d);schemas++;if(v?.$ref)refs++;
      fields+=Object.keys(v?.properties||{}).length;definitions+=Object.keys(v?.$defs||{}).length+Object.keys(v?.definitions||{}).length;
      for(const k of ['oneOf','anyOf','allOf','if'])if(v?.[k])branches+=v[k].length||1;
      C.children(v,child=>visit(child,d+1));
    }
    visit(s,0);
    const records=Maintenance.references(state.schemas).filter(x=>x.doc===name);
    const deps=new Set(records.filter(r=>r.target&&r.target.doc!==name).map(r=>r.target.doc));
    openSmall('Schema statistics',`<p class="hint">${h(name)} · depth counts nested schemas without expanding references.</p>
      <div class="tool-grid">${Object.entries({'Fields':fields,'Definitions':definitions,'References':refs,'Maximum depth':depth,'Branch rules':branches,'Subschemas':schemas-1,'External files':deps.size,'Unresolved links':records.filter(x=>x.error).length,'JSON bytes':new Blob([JSON.stringify(s)]).size}).map(([k,v])=>`<div class="rule-box"><span class="hint">${k}</span><h2>${v}</h2></div>`).join('')}</div>`);
  }
  function find(){
    const fields=[];
    for(const [doc,schema] of Object.entries(state.schemas))C.walk(schema,(v,path)=>{
      if(!/\/properties\/[^/]*$/.test(path))return;
      const name=C.unesc(path.split('/').at(-1)),{properties,$defs,...rules}=v;
      fields.push({doc,path,name,detail:[typeLabel(v),v.description,JSON.stringify(rules)].filter(Boolean).join(' · ')});
    });
    openSmall('Find fields',`<input id="find-query" placeholder="Name, description, type, enum, or constraint…"><p class="hint" id="find-count"></p><div id="find-results" class="tool-results"></div>`);
    const draw=()=>{
      const q=$('#find-query').value.toLowerCase().trim();
      const found=fields.filter(f=>(f.doc+' '+f.path+' '+f.name+' '+f.detail).toLowerCase().includes(q));
      $('#find-count').textContent=found.length+' matching fields'+(found.length>200?' · first 200 shown':'');
      $('#find-results').innerHTML=found.slice(0,200).map((f,i)=>`<button data-found="${i}" class="picker-item">${h(f.name)} <span class="hint">${h(f.detail.slice(0,150))}</span><small>${h(f.doc+'#'+f.path)}</small></button>`).join('');
      for(const el of $$('[data-found]'))el.onclick=()=>{
        const f=found[el.dataset.found];SchemaActions.jump(f.doc,f.path.slice(0,f.path.lastIndexOf('/properties/')));
        const field=$$('.field-name').find(input=>input.value===f.name);
        field?.focus();field?.scrollIntoView({block:'center'});
      };
    };
    $('#find-query').value=$('#search').value;$('#find-query').oninput=draw;draw();$('#find-query').select();
  }
  function marks(){
    const rows=Object.entries(state.graphMarks||{}).map(([key,mark])=>({...mark,key,...JSON.parse(key)}));
    openSmall('Bookmarks & notes',`<p class="hint">Use the star or Note in a schema node to save a workspace-only marker.</p>${rows.map((r,i)=>`<div class="branch-row"><button class="picker-item" data-mark="${i}">${r.star?'★ ':''}${h(r.doc+'#'+r.path)}<small>${h(r.note)}</small></button><button data-unmark="${i}" title="Remove marker">×</button></div>`).join('')}`);
    for(const el of $$('[data-mark]'))el.onclick=()=>{const r=rows[el.dataset.mark];SchemaActions.jump(r.doc,r.path);};
    for(const el of $$('[data-unmark]'))el.onclick=()=>{change(()=>delete state.graphMarks[rows[el.dataset.unmark].key]);marks();};
  }
  function commands(){
    const editing=$('#editor').open,schema=state.mode==='schema'&&state.activeSchema;
    if($('#small-dialog').open||$('#ai-dialog')?.open||$('#source-panel')?.dataset.dirty==='true')return;
    const list=[];
    const add=(id,title,fn,group)=>list.push({id,title,fn,group});
    const invoke=id=>()=>$('#'+id).click();
    if(!editing){
      add('infer','Infer schema from JSON',inferExamples,'Create');
      add('new','New schema',invoke('new-schema'),'Create');
      if(schema){
        add('find','Find fields and constraints',find,'Navigate');
        add('defs','Definitions and aliases',SchemaActions.definitions,'Navigate');
        add('review','Duplicate objects & unused definitions',SchemaActions.inspect,'Review');
        add('compare','Compare schema versions',SchemaActions.compare,'Review');
        add('stats','Schema statistics',stats,'Review');
        add('bundle','Bundle dependencies into one schema',SchemaActions.bundle,'Export');
      }
      add('map','Toggle minimap',invoke('toggle-map'),'Graph');
      add('reset','Show all branches and exit focus',Explorer.reset,'Graph');
      add('fit','Fit graph',fitGraph,'Graph');
      add('layout','Reset node positions',invoke('layout-reset'),'Graph');
      if(!$('#json-view').disabled)add('json','Edit JSON source',invoke('json-view'),'Edit');
    }else if(selection?.mode==='schema'){
      add('rules','Visual rules',invoke('visual-rules'),'Edit');
      add('usage','Find usages',invoke('usages'),'Review');
      if($('#extract'))add('extract',$('#extract').textContent,invoke('extract'),'Edit');
      add('source','Toggle split source',invoke('split-toggle'),'Edit');
      add('focus','Focus dependencies',invoke('focus-node'),'Graph');
    }
    add('marks','Bookmarks & notes',marks,'Navigate');
    add('preferences','Authoring preferences',preferences,'Settings');
    openSmall('Tools & commands',`<input id="command-search" placeholder="Search commands…  Ctrl + K" autocomplete="off"><div id="commands"></div>`);
    const draw=()=>{
      const query=$('#command-search').value.trim().toLowerCase();
      $('#commands').innerHTML=list.filter(x=>(x.title+' '+x.group).toLowerCase().includes(query)).map(x=>`<button data-command="${x.id}">${h(x.title)}<small>${x.group}</small></button>`).join('')||'<p class="hint">No matching commands</p>';
      for(const el of $$('[data-command]'))el.onclick=()=>{closeSmall();list.find(x=>x.id===el.dataset.command).fn();};
    };
    $('#commands').parentElement.onkeydown=e=>{
      const items=[$('#command-search'),...$$('[data-command]')],index=items.indexOf(document.activeElement);
      if(index<0)return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();items[(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();}
      if(index===0&&e.key==='Enter'){e.preventDefault();items[1]?.click();}
    };
    $('#command-search').oninput=draw;draw();$('#command-search').focus();
  }
  function syncSplit(){
    const panel=$('#source-panel'),enabled=split&&selection?.mode==='schema';
    $('#editor').classList.toggle('split-mode',enabled);
    if(!panel)return;
    panel.hidden=!enabled;
    panel.dataset.dirty='false';$('#editor-body').inert=false;
    if(!enabled)return;
    $('#split-toggle').setAttribute('aria-pressed','true');
    $('#split-json').value=JSON.stringify(schemaCurrent(),null,2);
    $('#split-error').textContent='';$('#split-apply').disabled=true;
  }
  function commit(){
    if($('#source-panel')?.dataset.dirty!=='true')return true;
    try{
      const value=JSON.parse($('#split-json').value);assertSchema(value);
      const {doc,path}=selection;
      if(!change(()=>{if(path)C.put(state.schemas[doc],path,value);else state.schemas[doc]=value;}))return false;
      showSchema();return true;
    }catch(e){$('#split-error').textContent=e.message;return false;}
  }
  function editor(doc,path,s){
    if(EMBED_MODE)return;
    SchemaActions.attach(doc,path,s);
    const key=JSON.stringify({doc,path}),mark=state.graphMarks?.[key]||{};
    const crumbs=[];
    C.walk(state.schemas[doc],(v,p)=>{if(p!==path&&Maintenance.within(path,p))crumbs.push(p);});
    $('#schema-tools').insertAdjacentHTML('beforebegin',`<div class="breadcrumb schema-crumbs">${crumbs.map((p,i)=>`<button data-crumb="${i}">${h(C.unesc(p.split('/').at(-1))||doc)}</button> / `).join('')}<span>${h(C.unesc(path.split('/').at(-1))||doc)}</span></div>`);
    for(const el of $$('[data-crumb]'))el.onclick=()=>openSchema({doc,path:crumbs[el.dataset.crumb]});
    $('#schema-tools').insertAdjacentHTML('beforeend',`<button id="focus-node">Focus</button><button id="bookmark" aria-pressed="${!!mark.star}">${mark.star?'★':'☆'} Bookmark</button><button id="note">${mark.note?'Edit note':'Note'}</button><button id="split-toggle">Split source</button>`);
    const update=next=>schemaChange(()=>{
      state.graphMarks??={};
      if(next.note||next.star)state.graphMarks[key]=next;else delete state.graphMarks[key];
    });
    $('#bookmark').onclick=()=>update({...mark,star:!mark.star});
    $('#note').onclick=()=>{
      openSmall('Workspace note',`<p class="hint">Shown on this card. Excluded from schema exports.</p><textarea id="note-text" rows="6">${h(mark.note)}</textarea><div class="modal-actions"><button class="primary" id="note-save">Save note</button></div>`);
      $('#note-save').onclick=()=>{update({...mark,note:$('#note-text').value.trim()});closeSmall();};
    };
    $('#focus-node').onclick=()=>{
      const node=C.index(state.schemas).nodes.find(n=>n.doc===doc&&n.path===path);
      if(!node){notify('Focus is available on graph nodes.');return;}
      $('#close-editor').click();Explorer.focus(node);
    };
    $('#split-toggle').onclick=()=>{split=!split;syncSplit();};
    syncSplit();
  }
  function init(){
    if(EMBED_MODE)return;
    try{
      const options=JSON.parse(localStorage.getItem(STORE+'.preferences')||'{}');
      for(const k of Object.keys(C.settings))C.settings[k]=options[k]===true;
    }catch{}
    $('.search-wrap').insertAdjacentHTML('beforebegin','<button id="tools" title="Tools & commands (Ctrl+K)">Tools <kbd>Ctrl K</kbd></button>');
    $('#tools').onclick=commands;
    $('#search').addEventListener('keydown',e=>{if(state.mode==='schema'&&e.key==='Enter')find();});
    $('#editor').insertAdjacentHTML('beforeend',`<section id="source-panel" hidden><div class="section-heading"><h3>Node JSON</h3><button id="split-reset">Revert</button></div>
      <textarea spellcheck="false" id="split-json" aria-label="Node JSON"></textarea><div class="tool-line"><span id="split-error" class="error-text"></span><button class="primary" id="split-apply">Apply JSON</button></div></section>`);
    $('#split-json').oninput=()=>{
      $('#editor-body').inert=true;$('#source-panel').dataset.dirty='true';$('#split-apply').disabled=false;
      try{assertSchema(JSON.parse($('#split-json').value));$('#split-error').textContent='Apply or revert to resume visual editing.';}
      catch(e){$('#split-error').textContent=e.message;}
    };
    $('#split-reset').onclick=syncSplit;$('#split-apply').onclick=commit;
    $('#editor').addEventListener('cancel',e=>{if(!commit())e.preventDefault();});
    $('.editor-head').addEventListener('click',e=>{if(!commit())e.stopImmediatePropagation();},true);
    $('#editor').addEventListener('close',()=>{if(!$('#editor').open){$('#source-panel').hidden=true;$('#editor').classList.remove('split-mode');}});
    document.addEventListener('keydown',e=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();commands();}
    });
  }
  return {init,editor,commit};
})();
