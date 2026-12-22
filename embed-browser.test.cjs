/* Real cross-origin iframe tests. No network providers, credentials or user files. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=process.env.SCHEMA_DOCK_TEST_ROOT||__dirname;
function server(){const s=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/host'){res.setHeader('Content-Type','text/html');res.end('<div id="a" style="height:550px"></div><div id="b" style="height:550px"></div><script src="/embed-client.js"></script>');return;}
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
});return new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve(s)));}
(async()=>{
  const editor=await server(),host=await server(),editorOrigin='http://127.0.0.1:'+editor.address().port,hostOrigin='http://127.0.0.1:'+host.address().port;
  let browser;
  try{
    browser=await chromium.launch({channel:'msedge',headless:true});const context=await browser.newContext({viewport:{width:1500,height:1300}}),page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await context.addInitScript(()=>{
      window.storageCalls=[];
      if(new URLSearchParams(location.search).get('embed')==='1'){
        for(const method of ['getItem','setItem','removeItem']){const original=Storage.prototype[method];Storage.prototype[method]=function(...args){storageCalls.push(method);return original.apply(this,args);};}
        const original=indexedDB.open.bind(indexedDB);indexedDB.open=(...args)=>{storageCalls.push('indexedDB.open');return original(...args);};
      }
    });
    const seed=await context.newPage();await seed.goto(editorOrigin+'/host');await seed.evaluate(()=>localStorage.setItem('schema-dock.workspace.v1','STANDALONE SENTINEL'));await seed.close();
    await page.goto(hostOrigin+'/host');
    await page.evaluate(async url=>{
      window.events=[];window.a=new SchemaDockEmbed(document.querySelector('#a'),{url});window.b=new SchemaDockEmbed(document.querySelector('#b'),{url});
      for(const type of ['changed','selectionChanged','validationChanged','saveSchemas','cancel'])a.on(type,m=>events.push(m));
      await Promise.all([a.ready,b.ready]);
    },editorOrigin+'/index.html');
    console.log('stage: ready');
    const frames=()=>page.frames().filter(f=>f.url().includes('embed=1'));
    const aFrame=frames()[0],bFrame=frames()[1];
    for(const frame of frames()){
      assert.deepEqual(await frame.evaluate(()=>storageCalls),[]);
      assert.deepEqual(await frame.evaluate(()=>Object.keys(state.schemas)),[]);
      assert.equal(await frame.locator('#ai-open').count(),0);
      assert.equal(await frame.evaluate(()=>[...document.scripts].some(s=>/file-ui|pwa.js|startup.js|schemas.bundle/.test(s.src))),false);
    }
    console.log('stage: empty isolation');
    const schemas={'Project.schema.json':{type:'object',properties:{name:{type:'string'},owner:{$ref:'Person.schema.json'}},additionalProperties:false},'Person.schema.json':{type:'object',properties:{name:{type:'string'},manager:{$ref:'#'}},additionalProperties:false}};
    assert.equal(await page.evaluate(async()=>{try{await a.loadSchemas({'bad.json':null},'bad.json');return false;}catch(e){return e.code;} }),'INVALID_PAYLOAD');
    await page.evaluate(async schemas=>{await a.loadSchemas(schemas,'Project.schema.json');await b.loadSchemas({'Other.json':{type:'object',properties:{value:{type:'number'}}}},'Other.json',{readOnly:true});},schemas);
    console.log('stage: loaded');
    assert.equal(await aFrame.locator('#schema-list button').count(),2);assert.equal(await bFrame.locator('#schema-list button').count(),1);
    // Wrong source, version, channel, or session cannot mutate a workspace.
    await page.evaluate(()=>{
      const base={protocol:'schema-dock',version:1,channel:a.channel,sessionId:a.sessionId,requestId:'untrusted',type:'cancel'};
      a.iframe.contentWindow.postMessage({...base,channel:'wrong'},a.origin);
      a.iframe.contentWindow.postMessage({...base,sessionId:'wrong'},a.origin);
      a.iframe.contentWindow.postMessage({...base,version:9},a.origin);
      b.iframe.contentWindow.postMessage({type:'attack',target:a.channel},b.origin);
    });
    await bFrame.evaluate(({target,sessionId,origin})=>parent.frames[0].postMessage({protocol:'schema-dock',version:1,channel:target,sessionId,requestId:'wrong-source',type:'cancel'},origin),{target:await page.evaluate(()=>a.channel),sessionId:await page.evaluate(()=>a.sessionId),origin:editorOrigin});
    assert.equal((await page.evaluate(()=>a.getState())).ended,false);
    console.log('stage: selection');
    await page.evaluate(()=>a.selectProperty('Project.schema.json','/properties/name'));
    assert.equal(await page.evaluate(()=>events.filter(e=>e.type==='selectionChanged').at(-1).fragment.type),'string');
    await page.evaluate(()=>a.selectProperty('Project.schema.json','',{openEditor:true}));
    await aFrame.locator('#type-description').fill('Host edited');await aFrame.locator('#type-description').press('Tab');
    assert.equal((await page.evaluate(()=>a.getState())).schemas['Project.schema.json'].description,'Host edited');
    assert.equal((await page.evaluate(()=>a.getState())).revision,1);
    assert.equal(await page.evaluate(()=>events.filter(e=>e.type==='changed').length),1);
    console.log('stage: edited');
    assert.equal(await bFrame.evaluate(()=>change(()=>{state.schemas['Other.json'].title='Forbidden';})),false);
    await page.evaluate(()=>b.selectProperty('Other.json','',{openEditor:true}));
    assert.equal(await bFrame.locator('#type-title').isDisabled(),true);
    await bFrame.locator('#editor-json').click();assert.equal(await bFrame.locator('#json-edit').getAttribute('readonly'),'');
    assert.equal(await bFrame.locator('#json-apply').isDisabled(),true);await bFrame.locator('#json-cancel').click();
    await bFrame.locator('#close-editor').click();await page.evaluate(()=>b.setReadOnly(false));
    await page.evaluate(()=>b.selectProperty('Other.json','',{openEditor:true}));assert.equal(await bFrame.locator('#type-title').isDisabled(),false);
    await bFrame.locator('#type-title').fill('Editable');await bFrame.locator('#type-title').press('Tab');
    console.log('stage: read only');
    // Raw pending rules must not be silently lost by host save.
    await aFrame.locator('#type-rules').fill('{"type":"object","additionalProperties":true}');
    assert.equal(await page.evaluate(async()=>{try{await a.save();}catch(e){return e.code;}}),'UNCOMMITTED_EDITS');
    await aFrame.locator('#apply-rules').click();await aFrame.locator('#close-editor').click();
    const validation=await page.evaluate(()=>a.validateData('Project.schema.json',{extra:3}));assert.equal(validation.validation.issues.length,0);assert.equal(validation.validation.complete,false);
    const invalid=await page.evaluate(()=>a.validateData('Project.schema.json',{owner:{name:3}}));assert.ok(invalid.validation.issues.length);
    assert.equal(await page.evaluate(async()=>{try{await a.selectProperty('Project.schema.json','/constructor');}catch(e){return e.code;}}),'INVALID_SELECTION');
    assert.equal(await page.evaluate(async()=>{try{await a.save({expectedRevision:0});}catch(e){return e.code;}}),'REVISION_MISMATCH');
    console.log('stage: save');
    await page.evaluate(()=>a.setReadOnly(true));
    const saved=await page.evaluate(()=>a.save());assert.equal(saved.schemas['Project.schema.json'].description,'Host edited');assert.equal(saved.schemas['Project.schema.json'].additionalProperties,true);assert.equal(saved.dirty,true);assert.equal(saved.ended,true);
    assert.equal(await page.evaluate(async()=>{try{await a.getState();}catch(e){return e.code;}}),'SESSION_ENDED');
    assert.equal(await page.evaluate(async schemas=>{try{await a.loadSchemas(schemas,'Project.schema.json');}catch(e){return e.code;}},schemas),'SESSION_ALREADY_LOADED');
    await page.evaluate(()=>b.cancel());assert.equal(await bFrame.evaluate(()=>Object.keys(state.schemas).length),0);
    assert.equal(await aFrame.evaluate(()=>change(()=>state.schemas={})),false);
    for(const frame of frames())assert.deepEqual(await frame.evaluate(()=>storageCalls),[]);
    await page.evaluate(()=>{a.dispose();b.dispose();});assert.equal(page.frames().length,1);
    console.log('stage: demo');
    // Demo exercises UI Save and cancellation as well as a fresh read-only session.
    await page.goto(editorOrigin+'/embed-demo.html');await page.waitForFunction(()=>document.querySelector('#status').textContent==='Session ready');
    let demoFrame=page.frames()[1];await demoFrame.locator('#embed-save').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Saved to host');
    await page.locator('#start').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Session ready');
    demoFrame=page.frames()[1];await demoFrame.locator('#embed-cancel').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Cancelled');
    // Optional AI is opt-in; boolean roots and unresolved-reference diagnostics round-trip.
    await page.goto(hostOrigin+'/host');
    await page.evaluate(async url=>{
      window.a=new SchemaDockEmbed(document.querySelector('#a'),{url,ai:true});window.validationEvents=[];
      a.on('validationChanged',event=>validationEvents.push(event));
      await a.loadSchemas({'Allowed.json':true,'Forbidden.json':false,'Broken.json':{$ref:'Missing.json'}},'Allowed.json');
    },editorOrigin+'/index.html');
    const aiFrame=page.frames()[1];assert.equal(await aiFrame.locator('#ai-open').count(),1);
    assert.equal(await page.evaluate(()=>validationEvents.at(-1).validation.issues.length),1);
    assert.equal((await page.evaluate(()=>a.validateData('Forbidden.json',{}))).validation.issues.length,1);
    await page.evaluate(()=>a.selectProperty('Forbidden.json',''));
    const booleans=await page.evaluate(()=>a.save());assert.equal(booleans.schemas['Forbidden.json'],false);assert.deepEqual(booleans.dataFiles,[]);
    assert.deepEqual(await aiFrame.evaluate(()=>storageCalls),[]);await page.evaluate(()=>a.dispose());
    await page.goto(editorOrigin+'/host');
    assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(()=>localStorage.getItem('schema-dock.workspace.v1')),'STANDALONE SENTINEL');
    console.log('Embedded cross-origin protocol, two-session isolation, storage, read-only, edits/events, partial validation, save/cancel, revision checks and SDK/demo passed.');
  }finally{if(browser)await browser.close();editor.close();host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
