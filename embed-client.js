/* Browser host client; dependency-free, safe to bundle with a pinned editor. */
(() => {
  'use strict';
  class SchemaDockEmbed {
    constructor(container,{url,ai=false,timeout=20000,title='Schema editor'}={}) {
      const target=new URL(url,location.href);
      if(!/^https?:$/.test(target.protocol)||location.origin==='null')throw Error('Embedding requires HTTP(S) origins.');
      this.origin=target.origin;this.channel=crypto.randomUUID();this.sessionId=crypto.randomUUID();this.timeout=timeout;
      this.pending=new Map();this.listeners=new Map();this.disposed=false;
      target.searchParams.set('embed','1');target.searchParams.set('parentOrigin',location.origin);target.searchParams.set('channel',this.channel);
      if(ai)target.searchParams.set('ai','1');else target.searchParams.delete('ai');
      this.iframe=document.createElement('iframe');this.iframe.title=title;this.iframe.src=target.href;
      this.iframe.style.cssText='width:100%;height:100%;border:0';
      this.ready=new Promise((resolve,reject)=>{this.resolveReady=resolve;this.rejectReady=reject;});
      this.ready.catch(()=>{}); // Early disposal is allowed even if the host has not awaited ready.
      this.readyTimer=setTimeout(()=>this.rejectReady(Error('Schema Dock ready timed out.')),timeout);
      this.receive=event=>{
        const m=event.data;
        if(this.disposed||event.source!==this.iframe.contentWindow||event.origin!==this.origin||!m||m.protocol!=='schema-dock'||m.version!==1||m.channel!==this.channel)return;
        if(m.type==='ready'&&m.sessionId===null){clearTimeout(this.readyTimer);this.resolveReady(m);}
        else if(m.sessionId!==this.sessionId&&!(m.type==='error'&&m.sessionId===null&&this.pending.has(m.requestId)))return;
        const request=this.pending.get(m.requestId);
        if(request){clearTimeout(request.timer);this.pending.delete(m.requestId);if(m.type==='error')request.reject(Object.assign(Error(m.error.message),{code:m.error.code}));else request.resolve(m);}
        for(const fn of this.listeners.get(m.type)||[])try{fn(m);}catch(error){console.error(error);}
      };
      window.addEventListener('message',this.receive);container.append(this.iframe);
    }
    on(type,listener){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(listener);return()=>this.listeners.get(type)?.delete(listener);}
    async request(type,payload={}) {
      await this.ready;if(this.disposed)throw Error('Schema Dock client is disposed.');
      const requestId=crypto.randomUUID();
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{this.pending.delete(requestId);reject(Error(type+' timed out.'));},this.timeout);
        this.pending.set(requestId,{resolve,reject,timer});
        try{this.iframe.contentWindow.postMessage({...payload,protocol:'schema-dock',version:1,channel:this.channel,sessionId:this.sessionId,requestId,type},this.origin);}catch(error){clearTimeout(timer);this.pending.delete(requestId);reject(error);}
      });
    }
    loadSchemas(schemas,activeSchema,{readOnly=false}={}){return this.request('loadSchemas',{schemas,activeSchema,readOnly});}
    save(options={}){return this.request('saveSchemas',options);}
    cancel(){return this.request('cancel');}
    getState(){return this.request('getState');}
    selectProperty(schema,pointer='',{openEditor=false}={}){return this.request('selectProperty',{schema,pointer,openEditor});}
    setReadOnly(readOnly){return this.request('setReadOnly',{readOnly});}
    validateData(schema,value){return this.request('validateData',{schema,value});}
    dispose(){
      if(this.disposed)return;this.disposed=true;clearTimeout(this.readyTimer);this.rejectReady(Error('Schema Dock disposed.'));
      for(const {reject,timer} of this.pending.values()){clearTimeout(timer);reject(Error('Schema Dock disposed.'));}
      this.pending.clear();this.listeners.clear();window.removeEventListener('message',this.receive);this.iframe.remove();
    }
  }
  window.SchemaDockEmbed=SchemaDockEmbed;
})();
