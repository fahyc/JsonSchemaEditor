const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://local').pathname).slice(1)||'index.html',file=path.resolve(__dirname,name);if(!file.startsWith(__dirname+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,body)=>{if(error){res.writeHead(404).end();return;}const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body);});});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1450,height:1000}}),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',d=>d.accept());
    await page.goto(url+'/?app=1');await page.waitForFunction(()=>window.WorkspaceFiles);
    await page.evaluate(async()=>{
      window.folder=await (await navigator.storage.getDirectory()).getDirectoryHandle('documents',{create:true});window.handles={};
      const samples={'project.schema.json':{$schema:'https://json-schema.org/draft/2020-12/schema',type:'object',properties:{$schema:{const:'project.schema.json'},name:{type:'string'},people:{type:'array',items:{$ref:'person.schema.json'}}},required:['name','people'],additionalProperties:false},'person.schema.json':{type:'object',properties:{name:{type:'string'},project:{$ref:'project.schema.json'}},required:['name'],additionalProperties:false},'project.sample.json':{$schema:'project.schema.json',name:'disk-v1',people:[]}};
      for(const [name,value]of Object.entries(samples)){const h=await folder.getFileHandle(name,{create:true}),w=await h.createWritable();await w.write(JSON.stringify(value));await w.close();handles[name]=h;}
      window.writeDisk=async(name,value)=>{const w=await handles[name].createWritable();await w.write(JSON.stringify(value));await w.close();};
      await WorkspaceFiles.openHandles([handles['project.sample.json']]);
    });
    await page.evaluate(()=>{window.nativeIdentity=FileSystemFileHandle.prototype.isSameEntry;window.identityCalls=0;FileSystemFileHandle.prototype.isSameEntry=function(){identityCalls++;return new Promise(()=>{});};window.showDirectoryPicker=async()=>folder;});
    await page.locator('#file-menu summary').click();await page.locator('#file-dependency-folder').click();await page.waitForFunction(()=>document.querySelectorAll('#schema-list .file-item').length===2&&!document.querySelector('#save-file').disabled);
    assert.equal(await page.evaluate(()=>identityCalls),0);assert.equal(await page.locator('#data-list .file-item').count(),1);assert.equal(await page.evaluate(()=>state.data.length),1);
    // Reopening a cyclic schema uses folder-relative paths, including handles
    // obtained independently for the same file, rather than native identity.
    await page.evaluate(()=>WorkspaceFiles.openHandles([handles['project.schema.json']]));assert.equal(await page.evaluate(()=>identityCalls),0);assert.equal(await page.evaluate(()=>Object.keys(state.schemas).length),2);
    await page.evaluate(()=>WorkspaceFiles.save());assert.equal(await page.evaluate(()=>WorkspaceFiles.status().saveFailed),false);assert.equal(await page.evaluate(()=>identityCalls),0);
    // Same filenames in separate folders must remain distinct.
    await page.evaluate(async()=>{const other=await folder.getDirectoryHandle('other',{create:true}),h=await other.getFileHandle('project.sample.json',{create:true}),w=await h.createWritable();await w.write('{"different":true}');await w.close();await WorkspaceFiles.openHandles([h]);});assert.equal(await page.evaluate(()=>state.data.length),2);assert.equal(await page.evaluate(()=>identityCalls),0);
    assert.deepEqual(errors,[]);console.log('Dependency identity regression passed: hung native comparisons bypassed, cyclic dependencies terminate, same-name files in different folders stay distinct.');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});