/* Keep installed and browser workspaces separate, including first-run examples. */
'use strict';
window.EMBED_MODE=new URLSearchParams(location.search).get('embed')==='1';
window.EMBED_AI=EMBED_MODE&&new URLSearchParams(location.search).get('ai')==='1';
window.EmbeddedSession={loaded:false,readOnly:true,ended:false};
if(EMBED_MODE)document.documentElement.classList.add('embedded');
window.APP_MODE=!EMBED_MODE&&(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true||new URLSearchParams(location.search).get('app')==='1');
window.workspaceReady=(async()=>{
  const scripts=[...(!APP_MODE&&!EMBED_MODE?['schemas.bundle.js','startup.js','legacy-examples.js']:[]),'core.js','rules-ui.js','inference.js','maintenance.js','maintenance-ui.js','inference-ui.js','explorer.js','workspace-tools.js','editing.js','layout.js','documents.js','promotion.js','root-promotion.js','promotion-ui.js','example-migration.js','graph-ui.js','json-editor.js','app.js',...(!EMBED_MODE||EMBED_AI?['ai.js','ai-providers.js','ai-ui.js']:[]),...(EMBED_MODE?['embed.js']:['file-ui.js','pwa.js'])];
  for(const src of scripts){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('Could not load '+src));document.body.append(s);});if(src==='app.js')await window.startupReady;}
})().catch(error=>{console.error(error);document.querySelector('#empty').hidden=false;document.querySelector('#empty').textContent=error.message+'. Restart your local server and reload.';});
