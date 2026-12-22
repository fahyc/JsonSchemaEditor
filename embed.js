/* Schema Dock embedding protocol v1. No standalone persistence or native file APIs. */
(() => {
  'use strict';
  const PROTOCOL='schema-dock', VERSION=1, params=new URLSearchParams(location.search);
  const channel=params.get('channel'), origin=params.get('parentOrigin');
  let sessionId=null, revision=0, baseline='', lastSignature='', lastDiagnostics='', selected=null, loading=false;
  const fail=(code,message)=>Object.assign(new Error(message),{code});
  const validId=v=>typeof v==='string'&&v.length>0&&v.length<=200;
  let trusted=false;
  try { const u=new URL(origin);trusted=parent!==self&&u.origin===origin&&/^https?:$/.test(u.protocol)&&validId(channel); } catch {}
  const toolbar=document.createElement('div');toolbar.className='embed-toolbar';
  toolbar.innerHTML='<strong>Embedded schema editor</strong><span id="embed-status">Waiting for host</span><button id="embed-save" class="primary">Save to host</button><button id="embed-cancel">Cancel</button>';
  const hiddenHeader=document.createElement('div');hiddenHeader.hidden=true;
  hiddenHeader.append(...document.querySelector('header').childNodes);
  document.querySelector('header').replaceChildren(hiddenHeader,toolbar);
  document.querySelector('.aside-note').textContent='Host-managed session · no local workspace storage';
  document.querySelectorAll('aside .aside-head').forEach((el,i)=>{if(i>0&&!EMBED_AI)el.hidden=true;});
  document.querySelector('#editor-promote-root').hidden=true;
  if(EMBED_AI)document.documentElement.classList.add('embedded-ai');
  const send=(type,payload={},requestId)=>{if(trusted)parent.postMessage({protocol:PROTOCOL,version:VERSION,channel,sessionId,type,...payload,...(requestId?{requestId}:{})},origin);};
  function jsonCopy(value) {
    let count=0;
    function walk(v,depth) {
      if(depth>100||++count>200000)throw fail('INVALID_PAYLOAD','Payload is too large or deeply nested.');
      if(v===null||typeof v==='string'||typeof v==='boolean')return;
      if(typeof v==='number'&&Number.isFinite(v))return;
      if(typeof v!=='object'||(Object.getPrototypeOf(v)!==Object.prototype&&!Array.isArray(v)))throw fail('INVALID_PAYLOAD','Only JSON values are accepted.');
      for(const entry of Object.values(v))walk(entry,depth+1);
    }
    walk(value,0);const text=JSON.stringify(value);
    if(text.length>10*1024*1024)throw fail('INVALID_PAYLOAD','Payload exceeds 10 MiB.');
    return JSON.parse(text);
  }
  function diagnostics() {
    const issues=[];
    for(const [name,schema] of Object.entries(state.schemas))try{assertSchema(schema);}catch(error){issues.push({path:name+'#',message:error.message});}
    try{issues.push(...schemaIssues());}catch(error){issues.push({path:'',message:error.message});}
    return {scope:'schema-structure-and-references',complete:false,issues};
  }
  const signature=()=>JSON.stringify({schemas:state.schemas,data:state.data});
  function snapshot(){return {activeSchema:state.activeSchema??null,schemas:C.clone(state.schemas),...(EMBED_AI?{dataFiles:C.clone(state.data)}:{}),revision,dirty:signature()!==baseline,readOnly:EmbeddedSession.readOnly,ended:EmbeddedSession.ended,selection:selected?C.clone(selected):null,validation:diagnostics()};}
  function pointer(doc,path) {
    if(!C.own(state.schemas,doc)||typeof path!=='string'||(path!==''&&!path.startsWith('/'))||/~(?![01])/u.test(path))throw fail('INVALID_SELECTION','Select an existing schema and JSON Pointer.');
    let fragment=state.schemas[doc];
    for(const key of path===''?[]:path.slice(1).split('/').map(C.unesc)){
      if(!fragment||typeof fragment!=='object'||!C.own(fragment,key))throw fail('INVALID_SELECTION','JSON Pointer does not exist.');
      fragment=fragment[key];
    }
    return fragment;
  }
  function select(doc,path='') {
    const fragment=pointer(doc,path);selected={schema:doc,pointer:path};
    send('selectionChanged',{...selected,fragment:C.clone(fragment),revision});
  }
  window.EmbeddedBridge={select};
  function controls() {
    const locked=!EmbeddedSession.loaded||EmbeddedSession.readOnly||EmbeddedSession.ended;
    for(const el of document.querySelectorAll('#small-dialog button'))if(!el.dataset.embedDisabled)el.dataset.embedDisabled=el.disabled?'yes':'no';
    for(const el of document.querySelectorAll('#editor input,#editor textarea,#editor select,#small-dialog input,#small-dialog textarea,#small-dialog select')) {
      if(!el.dataset.embedDisabled)el.dataset.embedDisabled=el.disabled?'yes':'no';
      if(el.tagName==='TEXTAREA')el.readOnly=locked;
      else el.disabled=locked||el.dataset.embedDisabled==='yes';
    }
    const mutationButtons='#visual-rules,.field-visual,#new-schema,#undo,#redo,#ai-open,.node-delete,.node-promote,#editor-promote-root,#add-field,#add-object,#add-variant,#apply-rules,#create-type,#name-create,#json-apply,.field-delete,.field-promote,.field-enum,[data-variant-delete]';
    for(const el of document.querySelectorAll(mutationButtons)) {
      if(el.id==='undo'||el.id==='redo')el.disabled=locked||!(el.id==='undo'?undo:redo).length;
      else el.disabled=locked;
    }
    for(const el of document.querySelectorAll('#small-dialog button:not(#json-cancel):not([value="cancel"])')){
      if(!el.dataset.embedDisabled)el.dataset.embedDisabled=el.disabled?'yes':'no';
      el.disabled=locked||el.dataset.embedDisabled==='yes';
    }
    $('#embed-save').disabled=!EmbeddedSession.loaded||EmbeddedSession.ended;
    $('#embed-cancel').disabled=!EmbeddedSession.loaded||EmbeddedSession.ended;
    const text=EmbeddedSession.ended?'Session closed':!EmbeddedSession.loaded?'Waiting for host':EmbeddedSession.readOnly?'Read-only':signature()!==baseline?'Unsaved changes':'Ready';
    if($('#embed-status').textContent!==text)$('#embed-status').textContent=text;
  }
  function updated() {
    if(loading||!EmbeddedSession.loaded||EmbeddedSession.ended){controls();return;}
    const current=signature();
    if(current!==lastSignature){lastSignature=current;revision++;send('changed',snapshot());}
    const validation=diagnostics(), serialized=JSON.stringify(validation);
    if(serialized!==lastDiagnostics){lastDiagnostics=serialized;send('validationChanged',{validation,revision});}
    if(state.activeSchema&&(!selected||selected.schema!==state.activeSchema))select(state.activeSchema,'');
    else if(selected)try{pointer(selected.schema,selected.pointer);}catch{if(state.activeSchema)select(state.activeSchema,'');else{selected=null;send('selectionChanged',{schema:null,pointer:null,fragment:null,revision});}}
    controls();
  }
  function requireSession(message) {
    if(!EmbeddedSession.loaded)throw fail('NO_SESSION','Load schemas first.');
    if(message.sessionId!==sessionId)throw fail('SESSION_MISMATCH','Session does not match.');
    if(EmbeddedSession.ended)throw fail('SESSION_ENDED','Create a new iframe for another editing session.');
  }
  function commit() {
    document.activeElement?.blur();
    if($('#small-dialog').open||$('#ai-dialog')?.open)throw fail('UNCOMMITTED_EDITS','Apply or close the open dialog before saving.');
    const rules=$('#type-rules');
    if(!EmbeddedSession.readOnly&&rules&&rules.value!==rules.defaultValue)throw fail('UNCOMMITTED_EDITS','Apply the edited schema rules before saving.');
    updated();
  }
  function finish(type,requestId) {
    if(type==='saveSchemas')commit();
    const result=snapshot();
    EmbeddedSession.ended=true;
    $('#ai-cancel')?.click();
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    if(type==='cancel'){
      // Cancellation never returns working copies as a save result.
      state={schemas:{},data:[],mode:'schema',activeSchema:null,activeData:null};selection=null;selected=null;undo=[];redo=[];render();
      send('cancel',{discarded:true,revision},requestId);
    }else send(type,{...result,ended:true},requestId);
    controls();
  }
  function command(message) {
    if(message.type==='loadSchemas') {
      if(EmbeddedSession.loaded)throw fail('SESSION_ALREADY_LOADED','Each iframe hosts one session. Create a new iframe to load another.');
      if(!validId(message.sessionId))throw fail('INVALID_PAYLOAD','A sessionId is required.');
      const schemas=jsonCopy(message.schemas), names=schemas&&typeof schemas==='object'&&!Array.isArray(schemas)?Object.keys(schemas):[];
      if(!names.length||names.length>256||names.some(name=>!name||name.length>1024||!['object','boolean'].includes(typeof schemas[name])||schemas[name]===null||Array.isArray(schemas[name])))throw fail('INVALID_PAYLOAD','Supply 1–256 named schema objects or booleans.');
      if(!C.own(schemas,message.activeSchema)||typeof message.readOnly!=='boolean')throw fail('INVALID_PAYLOAD','Supply activeSchema and a boolean readOnly.');
      for(const schema of Object.values(schemas))assertSchema(schema);
      sessionId=message.sessionId;loading=true;
      EmbeddedSession.loaded=true;EmbeddedSession.readOnly=message.readOnly;
      state={schemas,data:[],mode:'schema',activeSchema:message.activeSchema,activeData:null};selection=null;undo=[];redo=[];
      baseline=lastSignature=signature();lastDiagnostics='';revision=0;selected=null;render();loading=false;
      send('loaded',snapshot(),message.requestId);updated();return;
    }
    requireSession(message);
    if(message.expectedRevision!==undefined&&message.expectedRevision!==revision)throw fail('REVISION_MISMATCH','The workspace changed; request its state before retrying.');
    switch(message.type) {
      case 'getState':send('state',snapshot(),message.requestId);break;
      case 'saveSchemas':finish('saveSchemas',message.requestId);break;
      case 'cancel':finish('cancel',message.requestId);break;
      case 'setReadOnly':
        if(typeof message.readOnly!=='boolean')throw fail('INVALID_PAYLOAD','readOnly must be boolean.');
        if(message.readOnly&&!EmbeddedSession.readOnly)commit();
        EmbeddedSession.readOnly=message.readOnly;controls();send('readOnlyChanged',{readOnly:message.readOnly},message.requestId);break;
      case 'selectProperty': {
        const fragment=pointer(message.schema,message.pointer);
        state.activeSchema=message.schema;state.mode='schema';render();
        select(message.schema,message.pointer);
        if(message.openEditor===true&&fragment&&typeof fragment==='object'&&!Array.isArray(fragment))openSchema({doc:message.schema,path:message.pointer});
        send('selected',{selection:C.clone(selected)},message.requestId);break;
      }
      case 'validateData': {
        if(!C.own(state.schemas,message.schema))throw fail('INVALID_PAYLOAD','Unknown schema.');
        const value=jsonCopy(message.value),issues=C.validate(state.schemas,message.schema,state.schemas[message.schema],value);
        send('validationResult',{validation:{scope:'data',complete:false,issues},revision},message.requestId);break;
      }
      default:throw fail('UNKNOWN_COMMAND','Unknown integration command.');
    }
  }
  window.addEventListener('message',event=>{
    const m=event.data;
    if(!trusted||event.source!==parent||event.origin!==origin||!m||m.protocol!==PROTOCOL||m.channel!==channel)return;
    // Invalid envelopes and stale sessions never receive workspace information.
    if(!validId(m.requestId))return;
    if(m.version!==VERSION){send('error',{error:{code:'UNSUPPORTED_VERSION',message:'Use protocol version 1.'}},m.requestId);return;}
    if(sessionId!==null&&m.sessionId!==sessionId)return;
    try{command(m);}catch(error){console.error('[Schema Dock embed]',error);send('error',{error:{code:error.code||'INVALID_PAYLOAD',message:error.message}},m.requestId);}
  });
  const ui=type=>{try{requireSession({sessionId});finish(type);}catch(error){notify(error.message);send('error',{error:{code:error.code||'SAVE_FAILED',message:error.message}});}};
  $('#embed-save').onclick=()=>ui('saveSchemas');$('#embed-cancel').onclick=()=>ui('cancel');
  document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();event.stopImmediatePropagation();ui('saveSchemas');}},true);
  window.addEventListener('workspace-render',updated);
  new MutationObserver(controls).observe(document.querySelector('.workspace'),{childList:true,subtree:true});
  new MutationObserver(controls).observe(document.querySelector('#editor'),{childList:true,subtree:true});
  new MutationObserver(controls).observe(document.querySelector('#small-dialog'),{childList:true,subtree:true});
  controls();
  if(!trusted){$('#embed-status').textContent='Integration requires an iframe, parentOrigin and channel.';return;}
  send('ready',{capabilities:{commands:['loadSchemas','getState','saveSchemas','cancel','selectProperty','setReadOnly','validateData'],multipleSchemas:true,readOnly:true,ai:EMBED_AI,stablePropertyIdentifiers:false,validation:'partial; structure and references, not full metaschema validation'},editorVersion:'1.0.0-embed.1'});
})();
