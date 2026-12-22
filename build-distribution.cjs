/* Pinned static distribution. Explicit allowlist; never packages user files. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assets=['index.html','style.css','boot.js','core.js','editing.js','layout.js','documents.js','promotion.js','root-promotion.js','promotion-ui.js','example-migration.js','graph-ui.js','json-editor.js','app.js','file-ui.js','pwa.js','ai.js','ai-providers.js','ai-ui.js','embed.js','embed-client.js','embed-demo.html','EMBEDDING.md','README.md','LICENSE','sw.js','manifest.webmanifest','schemas.bundle.js','startup.js','legacy-examples.js','person.schema.json','task.schema.json','project.schema.json','project.example.json','notes.example.json','icons/icon.svg','icons/icon-192.png','icons/icon-512.png'];
const destination=path.resolve(process.argv[2]||path.join(__dirname,'schema-dock-1.0.0-embed.1'));
if(fs.existsSync(destination))throw Error('Destination already exists; choose a new directory.');
// Read everything before creating any output, so missing assets fail cleanly.
const contents=assets.map(name=>[name,fs.readFileSync(path.join(__dirname,name))]);
fs.mkdirSync(destination,{recursive:true});
const checksums={};
for(const [name,content]of contents){const target=path.join(destination,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,content,{flag:'wx'});checksums[name]=crypto.createHash('sha256').update(content).digest('hex');}
fs.writeFileSync(path.join(destination,'distribution.json'),JSON.stringify({editorVersion:'1.0.0-embed.1',protocol:1,checksums},null,2)+'\n',{flag:'wx'});
console.log('Built '+assets.length+' static assets: '+destination);
