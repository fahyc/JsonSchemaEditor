const {test}=require('node:test'),assert=require('node:assert/strict'),AI=require('./ai-providers.js');
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'x-request-id':'test-request'}});
const reply=(provider,data)=>provider==='gemini'?{candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'not the JSON result'},{text:JSON.stringify({data})}]}}]}:provider==='claude'?{stop_reason:'end_turn',content:[{type:'thinking',thinking:'not the JSON result'},{type:'text',text:JSON.stringify({data})}]}:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({data})}}]};
for(const provider of ['gemini','claude','grok']){
  test(provider+' generation uses correct authentication, options, JSON output and result extraction',async()=>{
    let diagnostic;
    const options=provider==='gemini'?{effort:'low',maxOutputTokens:5000,temperature:0,topP:.9}:provider==='claude'?{effort:'high',thinkingMode:'enabled',thinkingBudget:1024,maxOutputTokens:5000}:{effort:'high',maxOutputTokens:5000};
    const result=await AI.generate({provider,key:provider+'-key',workspace:'wrkspc_test',model:provider+'-text',prompt:'JSON contract',options,onResponse:r=>diagnostic=r,fetchImpl:async(url,request)=>{
      const body=JSON.parse(request.body);assert.ok(!request.body.includes(provider+'-key'));
      if(provider==='gemini'){
        assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-text:generateContent');assert.equal(request.headers['x-goog-api-key'],'gemini-key');assert.equal(request.headers.Authorization,undefined);assert.equal(body.generationConfig.responseMimeType,'application/json');assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,'low');assert.equal(body.generationConfig.temperature,0);assert.equal(body.generationConfig.topP,.9);assert.equal(body.contents[0].parts[0].text,'JSON contract');
      }else if(provider==='claude'){
        assert.equal(url,'https://api.anthropic.com/v1/messages');assert.equal(request.headers.Authorization,'Bearer claude-key');assert.equal(request.headers['anthropic-dangerous-direct-browser-access'],'true');assert.equal(request.headers['anthropic-workspace-id'],'wrkspc_test');assert.equal(body.max_tokens,5000);assert.deepEqual(body.thinking,{type:'enabled',budget_tokens:1024});assert.equal(body.output_config.effort,'high');assert.equal(body.messages[0].content,'JSON contract');
      }else{
        assert.equal(url,'https://api.x.ai/v1/chat/completions');assert.equal(request.headers.Authorization,'Bearer grok-key');assert.equal(body.max_completion_tokens,5000);assert.equal(body.reasoning_effort,'high');assert.equal(body.response_format.type,'json_object');assert.equal(body.messages[0].content,'JSON contract');
      }
      return json(reply(provider,[{id:'example'}]));
    }});
    assert.deepEqual(result,[{id:'example'}]);assert.equal(diagnostic.provider,provider);assert.equal(diagnostic.httpStatus,200);assert.equal(diagnostic.headers['x-request-id'],'test-request');
  });
  test(provider+' retains raw HTML, HTTP errors, malformed output, cancellation and redacts keys',async()=>{
    const base={provider,key:'secret-key',model:'test',prompt:'JSON'};
    for(const [status,raw]of [[502,'<html>bad gateway</html>'],[403,'{"error":{"message":"Denied secret-key"}}'],[200,JSON.stringify(reply(provider,{})).replace('\\"data\\":{}','\\"wrong\\":{}')]]){
      let dump;await assert.rejects(AI.generate({...base,onResponse:r=>dump=r,fetchImpl:async()=>new Response(raw,{status})}));assert.equal(dump.httpStatus,status);assert.ok(dump.responseText);assert.ok(!JSON.stringify(dump).includes('secret-key'));
    }
    for(const error of [new TypeError('Failed to fetch'),new DOMException('Stopped','AbortError')]){
      let dump;await assert.rejects(AI.generate({...base,onResponse:r=>dump=r,fetchImpl:async()=>{throw error;}}));assert.equal(dump.responseText,null);assert.ok(dump.error);
    }
  });
}
test('Gemini listing follows pages, filters by generation capability and excludes specialized models',async()=>{
  const calls=[];const models=await AI.listModels({provider:'gemini',key:'key',fetchImpl:async url=>{
    calls.push(url);return json(calls.length===1?{models:[{name:'models/gemini-flash',supportedGenerationMethods:['generateContent']},{name:'models/gemini-image',supportedGenerationMethods:['generateContent']},{name:'models/gemini-embedding',supportedGenerationMethods:['embedContent']}],nextPageToken:'next token'}:{models:[{name:'models/gemini-pro',supportedGenerationMethods:['generateContent']},{name:'models/gemini-flash',supportedGenerationMethods:['generateContent']}]});
  }});assert.deepEqual(models,['gemini-flash','gemini-pro']);assert.match(calls[1],/pageToken=next%20token/);assert.ok(calls.every(url=>!url.includes('key=')));
});
test('Claude listing follows pages, filters retired models and Grok excludes non-text families',async()=>{
  let calls=0;const models=await AI.listModels({provider:'claude',key:'key',fetchImpl:async url=>{calls++;if(calls===2)assert.match(url,/after_id=last/);return json(calls===1?{data:[{id:'claude-text'},{id:'claude-old',lifecycle:'retired'}],has_more:true,last_id:'last'}:{data:[{id:'claude-another'}],has_more:false});}});assert.deepEqual(models,['claude-another','claude-text']);
  assert.deepEqual(await AI.listModels({provider:'grok',key:'key',fetchImpl:async()=>json({data:[{id:'grok-text'},{id:'grok-vision'},{id:'grok-imagine-image'},{id:'grok-voice'},{id:'other'}]})}),['grok-text','grok-vision']);
});
test('pagination detects repeated/missing cursors instead of looping',async()=>{
  await assert.rejects(AI.listModels({provider:'gemini',key:'x',fetchImpl:async()=>json({models:[],nextPageToken:'repeat'})}),/did not advance/);
  await assert.rejects(AI.listModels({provider:'claude',key:'x',fetchImpl:async()=>json({data:[],has_more:true})}),/missing its cursor/);
});
test('provider options reject incompatible thinking settings and invalid budgets before network calls',()=>{
  assert.deepEqual(AI.optionsBody('gemini',{}),{});assert.deepEqual(AI.optionsBody('grok',{}),{});assert.deepEqual(AI.optionsBody('claude',{}),{max_tokens:4096});
  assert.deepEqual(AI.optionsBody('gemini',{thinkingBudget:-1}),{thinkingConfig:{thinkingBudget:-1}});
  assert.throws(()=>AI.optionsBody('gemini',{effort:'low',thinkingBudget:0}),/either/);assert.throws(()=>AI.optionsBody('gemini',{thinkingBudget:-2}),/at least/);
  assert.throws(()=>AI.optionsBody('claude',{thinkingBudget:1024}),/Manual/);assert.throws(()=>AI.optionsBody('claude',{thinkingMode:'enabled',thinkingBudget:1024,maxOutputTokens:1024}),/exceed/);assert.throws(()=>AI.optionsBody('claude',{thinkingMode:'enabled',thinkingBudget:12}),/1024/);
  assert.throws(()=>AI.optionsBody('grok',{temperature:3}),/between/);assert.throws(()=>AI.optionsBody('claude',{temperature:1.5}),/between/);assert.throws(()=>AI.optionsBody('grok',{maxOutputTokens:1.5}),/integer/);
});
test('refusals, incomplete output, thought-only output and wrong envelopes never become drafts',async()=>{
  const cases=[['gemini',{promptFeedback:{blockReason:'SAFETY'}}],['gemini',{candidates:[{finishReason:'MAX_TOKENS'}]}],['gemini',{candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'{"data":{}}'}]}}]}],['claude',{stop_reason:'refusal',content:[]}],['claude',{stop_reason:'max_tokens',content:[]}],['claude',{stop_reason:'end_turn',content:[{type:'text',text:'```json\n{"data":{}}\n```'}]}],['grok',{choices:[{finish_reason:'length',message:{content:'{"data":{}}'}}]}],['grok',{choices:[{finish_reason:'stop',message:{refusal:'No'}}]}]];
  for(const [provider,body]of cases)await assert.rejects(AI.generate({provider,key:'key',model:'text',prompt:'JSON',fetchImpl:async()=>json(body)}));
});
test('OpenAI remains compatible and provider selectors cannot redirect keys to unknown origins',async()=>{
  assert.deepEqual(await AI.generate({provider:'openai',key:'x',model:'gpt-test',prompt:'JSON',options:{temperature:.5},fetchImpl:async(url,init)=>{assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(JSON.parse(init.body).temperature,.5);return json({status:'completed',output:[{content:[{type:'output_text',text:'{"data":null}'}]}]});}}),null);
  for(const provider of ['bad','constructor','__proto__'])await assert.rejects(AI.listModels({provider,key:'key',fetchImpl:async()=>{throw Error('Must not fetch');}}),/Unknown AI provider/);
});
