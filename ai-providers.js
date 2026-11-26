/* Provider transports. Credentials stay in memory and only go to fixed API origins. */
(function(root){
  'use strict';
  const Base=typeof module==='object'?require('./ai.js'):root.SchemaAI;
  const C=typeof module==='object'?require('./core.js'):root.SchemaCore;
  const providers={
    openai:{name:'OpenAI',base:'https://api.openai.com/v1/'},
    gemini:{name:'Gemini',base:'https://generativelanguage.googleapis.com/v1beta/'},
    claude:{name:'Claude',base:'https://api.anthropic.com/v1/'},
    grok:{name:'Grok',base:'https://api.x.ai/v1/'}
  };
  const providerOf=id=>{if(!C.own(providers,id))throw Error('Unknown AI provider.');return providers[id];};
  const present=v=>v!==undefined&&v!=='';
  function integer(value,label,min=1){const n=Number(value);if(!Number.isSafeInteger(n)||n<min)throw Error(label+' must be an integer of at least '+min+'.');return n;}
  function enumValue(v,values,label){if(!values.includes(v))throw Error('Invalid '+label+'.');return v;}
  function sampling(options={},maxTemperature=2){const out={};for(const [input,output,max]of [['temperature','temperature',maxTemperature],['topP','top_p',1]])if(present(options[input])){const n=Number(options[input]);if(!Number.isFinite(n)||n<0||n>max)throw Error(input+' must be between 0 and '+max+'.');out[output]=n;}return out;}
  async function request({provider,key,endpoint,body,signal,fetchImpl=fetch,onResponse,workspace}){
    const config=providerOf(provider),secret=key.trim();
    const headers={...(body?{'Content-Type':'application/json'}:{})};
    if(provider==='gemini')headers['x-goog-api-key']=secret;
    else headers.Authorization='Bearer '+secret;
    if(provider==='claude'){
      headers['anthropic-version']='2026-10-21';headers['anthropic-dangerous-direct-browser-access']='true';
      if(workspace?.trim())headers['anthropic-workspace-id']=workspace.trim();
    }
    const diagnostic={provider,time:new Date().toISOString(),endpoint,httpStatus:null,headers:{},responseText:null,error:null};
    try{
      const response=await fetchImpl(config.base+endpoint,{method:body?'POST':'GET',redirect:'error',headers,signal,...(body?{body:JSON.stringify(body)}:{})});
      diagnostic.httpStatus=response.status;diagnostic.headers=Object.fromEntries(response.headers.entries());diagnostic.responseText=await response.text();
      let parsed;try{parsed=JSON.parse(diagnostic.responseText);}catch{throw Error(config.name+' returned non-JSON content (HTTP '+response.status+'). See response history.');}
      if(!response.ok)throw Error(config.name+' HTTP '+response.status+': '+(parsed?.error?.message||parsed?.error||response.statusText));
      return parsed;
    }catch(error){diagnostic.error=error.name==='AbortError'?'Request cancelled.':error.message;throw error;}
    finally{onResponse?.(JSON.parse(secret?JSON.stringify(diagnostic).replaceAll(secret,'[redacted API key]'):JSON.stringify(diagnostic)));}
  }
  function isTextModel(provider,model){
    if(!model)return false;const id=typeof model==='string'?model:model.id||model.name||'';
    if(provider==='openai')return Base.isTextModel(id);
    if(provider==='claude')return /^claude-/i.test(id)&&!['retired','archived'].includes(model.lifecycle);
    if(provider==='grok')return /^grok-/i.test(id)&&!/(image|video|voice|audio|tts|embedding|imagine)/i.test(id);
    const methods=model.supportedGenerationMethods||[];
    return /^(models\/)?(gemini|gemma)-/i.test(id)&&methods.includes('generateContent')&&!/(image|audio|tts|embedding|robotics|video|computer-use)/i.test(id);
  }
  async function listModels(args){
    const provider=args.provider||'openai';providerOf(provider);
    if(!args.key.trim())throw Error('Enter an API key before loading models.');
    if(provider==='openai')return Base.listModels({...args,onResponse:r=>args.onResponse?.({provider,...r})});
    const all=[],seen=new Set();let cursor='';
    do{
      const endpoint=provider==='gemini'?'models?pageSize=100'+(cursor?'&pageToken='+encodeURIComponent(cursor):''):provider==='claude'?'models?limit=100'+(cursor?'&after_id='+encodeURIComponent(cursor):''):'models';
      const body=await request({...args,provider,endpoint});const rows=provider==='gemini'?body?.models:body?.data;
      if(!Array.isArray(rows))throw Error('Unexpected model list. See response history.');
      all.push(...rows.filter(m=>isTextModel(provider,m)).map(m=>(m.id||m.name).replace(/^models\//,'')));
      cursor=provider==='gemini'?body.nextPageToken||'':provider==='claude'&&body.has_more?body.last_id:'';
      if(provider==='claude'&&body.has_more&&!cursor)throw Error('Model list pagination is missing its cursor.');
      if(cursor){if(seen.has(cursor)||seen.size>=100)throw Error('Model list pagination did not advance.');seen.add(cursor);}
    }while(cursor);
    return [...new Set(all)].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  }
  function optionsBody(provider,options={}){
    if(provider==='openai')return {...Base.optionsBody(options),...sampling(options)};
    const sample=sampling(options,provider==='claude'?1:2),max=present(options.maxOutputTokens)?integer(options.maxOutputTokens,'Maximum output tokens'):undefined;
    if(provider==='grok')return {...sample,...(max?{max_completion_tokens:max}:{}),...(options.effort?{reasoning_effort:enumValue(options.effort,['low','medium','high','xhigh'],'thinking effort')}:{})};
    if(provider==='gemini'){
      if(options.effort&&present(options.thinkingBudget))throw Error('Choose either a Gemini thinking level or a thinking token budget.');
      const thinkingConfig=options.effort?{thinkingLevel:enumValue(options.effort,['minimal','low','medium','high'],'thinking level')}:present(options.thinkingBudget)?{thinkingBudget:integer(options.thinkingBudget,'Thinking budget',-1)}:null;
      return {...(sample.temperature!==undefined?{temperature:sample.temperature}:{}),...(sample.top_p!==undefined?{topP:sample.top_p}:{}),...(max?{maxOutputTokens:max}:{}),...(thinkingConfig?{thinkingConfig}:{})};
    }
    if(provider!=='claude')throw Error('Unknown AI provider.');
    const out={...sample,max_tokens:max||4096};
    if(options.effort)out.output_config={effort:enumValue(options.effort,['low','medium','high','xhigh','max'],'thinking effort')};
    if(options.thinkingMode){
      enumValue(options.thinkingMode,['adaptive','enabled','disabled','between_tools'],'thinking mode');out.thinking={type:options.thinkingMode};
      if(options.thinkingMode==='enabled'){
        out.thinking.budget_tokens=present(options.thinkingBudget)?integer(options.thinkingBudget,'Thinking budget',1024):1024;
        if(out.thinking.budget_tokens>=out.max_tokens)throw Error('Claude maximum output tokens must exceed its thinking budget.');
      }else if(present(options.thinkingBudget))throw Error('A Claude thinking budget requires Manual thinking mode.');
    }else if(present(options.thinkingBudget))throw Error('Select Manual thinking mode to set a Claude thinking budget.');
    return out;
  }
  function unwrap(text){
    let value;try{value=JSON.parse(text);}catch{throw Error('The response was not valid JSON. See response history.');}
    if(!value||Array.isArray(value)||!C.own(value,'data')||Object.keys(value).length!==1)throw Error('Expected a JSON object containing only the data key. See response history.');
    return value.data;
  }
  async function generate(args){
    const provider=args.provider||'openai';providerOf(provider);
    if(!args.key.trim()||!args.model.trim())throw Error('Enter an API key and model.');
    if(provider==='openai'){
      const sample=sampling(args.options);return Base.generate({...args,fetchImpl:async(url,init)=>{
        const body={...JSON.parse(init.body),...sample};return (args.fetchImpl||fetch)(url,{...init,redirect:'error',body:JSON.stringify(body)});
      },onResponse:r=>args.onResponse?.({provider,...r})});
    }
    const extra=optionsBody(provider,args.options),model=args.model.trim();let endpoint,body;
    if(provider==='gemini'){
      endpoint='models/'+encodeURIComponent(model.replace(/^models\//,''))+':generateContent';
      body={contents:[{role:'user',parts:[{text:args.prompt}]}],generationConfig:{...extra,responseMimeType:'application/json'}};
    }else if(provider==='claude'){
      endpoint='messages';body={model,...extra,system:'Return only valid JSON with exactly one key, data. Follow the output contract in the user message. Do not use Markdown fences.',messages:[{role:'user',content:args.prompt}]};
    }else{
      endpoint='chat/completions';body={model,...extra,messages:[{role:'user',content:args.prompt}],response_format:{type:'json_object'}};
    }
    const response=await request({...args,provider,endpoint,body});if(!response||typeof response!=='object'||Array.isArray(response))throw Error('Unexpected response structure. See response history.');let text;
    if(provider==='gemini'){
      if(response.promptFeedback?.blockReason)throw Error('Gemini blocked the prompt: '+response.promptFeedback.blockReason);
      const candidate=response.candidates?.[0];if(!candidate||candidate.finishReason!=='STOP')throw Error('Gemini generation did not complete: '+(candidate?.finishReason||'no candidate')+'. See response history.');
      text=(candidate.content?.parts||[]).filter(part=>!part.thought&&typeof part.text==='string').map(part=>part.text).join('');
    }else if(provider==='claude'){
      if(response.stop_reason==='refusal'||response.content?.some(part=>part.type==='refusal'))throw Error('Claude declined this request. See response history.');
      if(response.stop_reason!=='end_turn')throw Error('Claude generation did not complete: '+(response.stop_reason||'unknown status')+'. See response history.');
      text=(response.content||[]).filter(part=>part.type==='text').map(part=>part.text).join('');
    }else{
      const choice=response.choices?.[0];if(choice?.message?.refusal)throw Error('Grok declined this request. See response history.');
      if(choice?.finish_reason!=='stop')throw Error('Grok generation did not complete: '+(choice?.finish_reason||'no choice')+'. See response history.');
      text=choice.message?.content;
    }
    return unwrap(text);
  }
  const api={...Base,providers,listModels,generate,isTextModel,optionsBody};if(typeof module==='object')module.exports=api;else root.ProviderAI=api;
})(typeof window==='object'?window:globalThis);
