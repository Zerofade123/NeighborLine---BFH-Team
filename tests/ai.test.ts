// The AI layer: provider selection, the two adapters, and the three enrichment functions on each provider.
// No network: every request goes to a mocked fetcher. Run with
//   node --experimental-strip-types --test tests/ai.test.ts
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {selectProvider,complete,providers} from "../lib/ai/index.ts";
import {anthropic} from "../lib/ai/anthropic.ts";
import {openai} from "../lib/ai/openai.ts";
import {matchesSchema,parseStructured} from "../lib/ai/json.ts";
import {aiReady,guideRequest,draftRequest,suggestAttributes} from "../lib/community/enrichment.ts";

const schema={type:'object',properties:{title:{type:'string'},done:{type:'boolean'}},required:['title','done'],additionalProperties:false};
const base={instructions:'Follow the rules.',input:'{"notes":"a desk"}',schema,schemaName:'unit_schema',maxTokens:300,model:'claude-haiku-5-5',apiKey:'unit-test-not-real'};
const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

// A Messages API reply. Current Claude models may put a thinking block before the text.
const claudeBody=(value:unknown,extra:any={})=>({id:'msg_unit',type:'message',role:'assistant',model:'claude-haiku-5-5',content:[{type:'thinking',thinking:'',signature:'unit'},{type:'text',text:typeof value==='string'?value:JSON.stringify(value)}],stop_reason:'end_turn',usage:{input_tokens:10,output_tokens:10},...extra});
const openaiBody=(value:unknown)=>({output:[{content:[{type:'output_text',text:typeof value==='string'?value:JSON.stringify(value)}]}]});
type Call={url:string;options:any;body:any};
function recorder(reply:(call:Call)=>Response){
  const calls:Call[]=[];
  const fetcher:any=async(url:any,options:any)=>{const call={url:String(url),options,body:JSON.parse(options.body)};calls.push(call);return reply(call)};
  return {calls,fetcher};
}
// Each provider under test: its environment, how it wraps a model answer, and how to read the request it received.
const kinds=[
  {name:'anthropic',env:{ANTHROPIC_API_KEY:'unit-test-not-real'},url:'https://api.anthropic.com/v1/messages',reply:(value:unknown)=>Response.json(claudeBody(value)),
    read:(body:any)=>({instructions:body.system,text:body.messages[0].content.find((b:any)=>b.type==='text').text,image:body.messages[0].content.find((b:any)=>b.type==='image')})},
  {name:'openai',env:{AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:'unit-test-not-real'},url:'https://api.openai.com/v1/responses',reply:(value:unknown)=>Response.json(openaiBody(value)),
    read:(body:any)=>typeof body.input==='string'?{instructions:body.instructions,text:body.input,image:undefined}:{instructions:body.instructions,text:body.input[0].content.find((b:any)=>b.type==='input_text').text,image:body.input[0].content.find((b:any)=>b.type==='input_image')}}
];

test('provider selection: explicit choice, key order, model override, switches and legacy variables',()=>{
  const a='anthropic-key',o='openai-key';
  const pick=(env:any)=>{const s=selectProvider(env);return s?s.provider.id+':'+s.model:null};
  const matrix:[any,string|null][]=[
    [{},null],
    // Legacy variables keep working.
    [{AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:o},'openai:gpt-4.1-mini'],
    [{AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:o,AI_MATCHING_MODEL:'gpt-4o-mini'},'openai:gpt-4o-mini'],
    [{AI_MATCHING_ENABLED:'true'},null],
    [{AI_MATCHING_ENABLED:'false',OPENAI_API_KEY:o},null],
    [{AI_MATCHING_ENABLED:'false',ANTHROPIC_API_KEY:a},null],
    // A key alone is enough; Anthropic comes first when both are present.
    [{OPENAI_API_KEY:o},'openai:gpt-4.1-mini'],
    [{ANTHROPIC_API_KEY:a},'anthropic:claude-haiku-5-5'],
    [{ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o},'anthropic:claude-haiku-5-5'],
    [{ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o,AI_MATCHING_MODEL:'gpt-4o-mini'},'anthropic:claude-haiku-5-5'],
    [{ANTHROPIC_API_KEY:'',OPENAI_API_KEY:o},'openai:gpt-4.1-mini'],
    [{ANTHROPIC_API_KEY:'  ',OPENAI_API_KEY:''},null],
    // AI_PROVIDER decides, and is never replaced by another provider.
    [{AI_PROVIDER:'openai',ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o},'openai:gpt-4.1-mini'],
    [{AI_PROVIDER:' OpenAI ',ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o},'openai:gpt-4.1-mini'],
    [{AI_PROVIDER:'anthropic',ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o},'anthropic:claude-haiku-5-5'],
    [{AI_PROVIDER:'anthropic',OPENAI_API_KEY:o},null],
    [{AI_PROVIDER:'openai',ANTHROPIC_API_KEY:a},null],
    [{AI_PROVIDER:'gemini',ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o},null],
    // AI_MODEL overrides the default of the selected provider, and the legacy model name.
    [{ANTHROPIC_API_KEY:a,AI_MODEL:'claude-sonnet-5-5'},'anthropic:claude-sonnet-5-5'],
    [{OPENAI_API_KEY:o,AI_MODEL:'gpt-4.1',AI_MATCHING_MODEL:'gpt-4o-mini'},'openai:gpt-4.1'],
    [{AI_PROVIDER:'openai',ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o,AI_MODEL:'gpt-4.1'},'openai:gpt-4.1'],
    // AI_ENABLED=false wins over everything.
    [{AI_ENABLED:'false',ANTHROPIC_API_KEY:a,OPENAI_API_KEY:o},null],
    [{AI_ENABLED:'FALSE',AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:o},null],
    [{AI_ENABLED:'true',ANTHROPIC_API_KEY:a},'anthropic:claude-haiku-5-5'],
    [{AI_ENABLED:'true',AI_MATCHING_ENABLED:'false',ANTHROPIC_API_KEY:a},null]
  ];
  for(const [env,expected] of matrix){
    assert.equal(pick(env),expected,JSON.stringify(env));
    assert.equal(aiReady(env),expected!==null,JSON.stringify(env));
  }
  assert.equal(selectProvider({ANTHROPIC_API_KEY:'  spaced-key  '})?.apiKey,'spaced-key');
  assert.deepEqual(providers.map(p=>p.id),['anthropic','openai']);
});

test('Anthropic request: Messages API URL, headers, model, system prompt, JSON schema and image block',async()=>{
  const {calls,fetcher}=recorder(()=>Response.json(claudeBody({title:'A desk',done:true})));
  assert.deepEqual(await anthropic.complete({...base,image:photo,fetcher}),{title:'A desk',done:true});
  assert.equal(calls.length,1);
  const {url,options,body}=calls[0];
  assert.equal(url,'https://api.anthropic.com/v1/messages');
  assert.equal(options.method,'POST');assert.equal(options.redirect,'manual');assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(options.headers,{'x-api-key':'unit-test-not-real','anthropic-version':'2026-10-21','Content-Type':'application/json'});
  assert.equal(body.model,'claude-haiku-5-5');
  assert.equal(body.system,'Follow the rules.');
  assert.ok(body.max_tokens>=300,'The visible answer keeps its full budget');
  assert.deepEqual(body.output_config,{effort:'low',format:{type:'json_schema',schema}});
  assert.equal(body.messages.length,1);assert.equal(body.messages[0].role,'user');
  // The data URL prefix is removed: the API takes the media type and the bare base64 separately. Image first, then text.
  assert.deepEqual(body.messages[0].content,[{type:'image',source:{type:'base64',media_type:'image/jpeg',data:'/9j/4AAQSkZJRgABAQ=='}},{type:'text',text:'{"notes":"a desk"}'}]);
  // Nothing the current API version rejects, and no key in the body.
  for(const key of ['temperature','top_p','top_k','thinking','tools','tool_choice','stream'])assert.ok(!(key in body),key);
  assert.ok(!options.body.includes('unit-test-not-real'));
});
test('Anthropic request: text only without a photo, effort left out for models that reject it, unreadable photo refused',async()=>{
  const {calls,fetcher}=recorder(()=>Response.json(claudeBody({title:'A desk',done:false})));
  await anthropic.complete({...base,fetcher});
  assert.deepEqual(calls[0].body.messages[0].content,[{type:'text',text:'{"notes":"a desk"}'}]);
  await anthropic.complete({...base,model:'claude-haiku-4-5',fetcher});
  assert.deepEqual(calls[1].body.output_config,{format:{type:'json_schema',schema}});
  await anthropic.complete({...base,model:'claude-sonnet-5-5',fetcher});
  assert.equal(calls[2].body.output_config.effort,'low');assert.equal(calls[2].body.model,'claude-sonnet-5-5');
  assert.equal(await anthropic.complete({...base,image:'https://example.com/chair.jpg',fetcher}),null);
  assert.equal(await anthropic.complete({...base,image:'data:text/html;base64,PGI+',fetcher}),null);
  assert.equal(calls.length,3,'A photo that cannot be sent as an image is never sent as something else');
});
test('Anthropic replies: valid JSON is parsed, every failure gives null',async()=>{
  const reply=(value:unknown,extra:any={},status=200)=>(async()=>Response.json(claudeBody(value,extra),{status})) as any;
  const ask=(fetcher:any,more:any={})=>anthropic.complete({...base,...more,fetcher});
  assert.deepEqual(await ask(reply({title:'A desk',done:true})),{title:'A desk',done:true});
  // Text blocks are read by type, wherever they are, and joined.
  assert.deepEqual(await ask((async()=>Response.json({content:[{type:'thinking',thinking:'',signature:'s'},{type:'text',text:'{"title":"A de'},{type:'text',text:'sk","done":false}'}],stop_reason:'end_turn'})) as any),{title:'A desk',done:false});
  // HTTP errors, including a redirect that was not followed.
  for(const status of [400,401,404,429,500,529])assert.equal(await ask((async()=>Response.json({type:'error',error:{type:'api_error',message:'unit'}},{status})) as any),null,String(status));
  assert.equal(await ask((async()=>new Response(null,{status:302,headers:{Location:'https://example.com/'}})) as any),null);
  // Network failure and timeout.
  assert.equal(await ask((async()=>{throw new Error('network down')}) as any),null);
  // A server that never answers. The pending timer stands in for the open socket that keeps a real request alive.
  const hanging:any=(_url:any,options:any)=>new Promise((_resolve,reject)=>{const socket=setTimeout(()=>{},5000);options.signal.addEventListener('abort',()=>{clearTimeout(socket);reject(options.signal.reason)})});
  const started=Date.now();assert.equal(await ask(hanging,{timeoutMs:20}),null);assert.ok(Date.now()-started<2000);
  // Malformed JSON, in the body or in the answer.
  assert.equal(await ask((async()=>new Response('<html>bad gateway</html>',{status:200})) as any),null);
  assert.equal(await ask(reply('{"title":"A desk","done":')),null);
  assert.equal(await ask(reply('Sorry, I cannot help with that.')),null);
  assert.equal(await ask(reply('')),null);
  assert.equal(await ask((async()=>Response.json({content:[],stop_reason:'end_turn'})) as any),null);
  assert.equal(await ask((async()=>Response.json({})) as any),null);
  // Output that does not fit the schema.
  assert.equal(await ask(reply({title:'A desk'})),null,'missing required key');
  assert.equal(await ask(reply({title:'A desk',done:'yes'})),null,'wrong type');
  assert.equal(await ask(reply({title:'A desk',done:true,extra:1})),null,'unexpected key');
  assert.equal(await ask(reply(['A desk'])),null,'not an object');
  assert.equal(await ask(reply('null')),null);
  // A refusal or a truncated answer is never trusted, even when the text happens to parse.
  assert.equal(await ask(reply({title:'A desk',done:true},{stop_reason:'refusal'})),null);
  assert.equal(await ask(reply({title:'A desk',done:true},{stop_reason:'max_tokens'})),null);
});
test('both adapters wait 10 seconds at most by default',async()=>{
  const original=AbortSignal.timeout,seen:number[]=[];
  AbortSignal.timeout=((ms:number)=>{seen.push(ms);return original.call(AbortSignal,ms)}) as any;
  try{
    await anthropic.complete({...base,fetcher:(async()=>Response.json(claudeBody({title:'x',done:true}))) as any});
    await openai.complete({...base,model:'gpt-4.1-mini',fetcher:(async()=>Response.json(openaiBody({title:'x',done:true}))) as any});
  }finally{AbortSignal.timeout=original}
  assert.deepEqual(seen,[10000,10000]);
});
test('OpenAI request is unchanged: Responses API, store false, manual redirect, strict JSON schema',async()=>{
  const {calls,fetcher}=recorder(()=>Response.json(openaiBody({title:'A desk',done:true})));
  assert.deepEqual(await openai.complete({...base,model:'gpt-4.1-mini',fetcher}),{title:'A desk',done:true});
  const {url,options,body}=calls[0];
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(options.method,'POST');assert.equal(options.redirect,'manual');assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(options.headers,{Authorization:'Bearer unit-test-not-real','Content-Type':'application/json'});
  assert.deepEqual(body,{model:'gpt-4.1-mini',store:false,max_output_tokens:300,instructions:'Follow the rules.',input:'{"notes":"a desk"}',text:{format:{type:'json_schema',name:'unit_schema',strict:true,schema}}});
  await openai.complete({...base,model:'gpt-4.1-mini',image:photo,fetcher});
  assert.deepEqual(calls[1].body.input,[{role:'user',content:[{type:'input_text',text:'{"notes":"a desk"}'},{type:'input_image',image_url:photo,detail:'low'}]}]);
  assert.equal(await openai.complete({...base,fetcher:(async()=>Response.json(openaiBody({title:'A desk'}))) as any}),null);
  assert.equal(await openai.complete({...base,fetcher:(async()=>Response.json({error:'rate limited'},{status:429})) as any}),null);
});
test('the schema check covers the shapes the app sends',()=>{
  const nested={type:'object',properties:{kind:{type:'string',enum:['','chair']},count:{type:'integer'},tags:{type:'array',items:{type:'string'}},inner:{type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false}},required:['kind','inner'],additionalProperties:false};
  assert.ok(matchesSchema({kind:'chair',count:2,tags:['a'],inner:{ok:true}},nested));
  assert.ok(matchesSchema({kind:'',inner:{ok:false}},nested));
  for(const bad of [{kind:'weapon',inner:{ok:true}},{kind:'chair',inner:{}},{kind:'chair',inner:{ok:true,more:1}},{kind:'chair',count:1.5,inner:{ok:true}},{kind:'chair',tags:[1],inner:{ok:true}},{kind:'chair',inner:null},null,'chair',[]])assert.equal(matchesSchema(bad,nested),false,JSON.stringify(bad));
  assert.equal(parseStructured('{"kind":"chair","inner":{"ok":true}}',nested)!==null,true);
  assert.equal(parseStructured('not json',nested),null);assert.equal(parseStructured(undefined,nested),null);
});
test('no AI SDK: adapters use plain fetch and package.json has no provider dependency',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
  const dependencies=Object.keys({...manifest.dependencies,...manifest.devDependencies});
  for(const name of dependencies)assert.ok(!/^(@anthropic-ai\/|openai$|@ai-sdk\/|ai$|langchain|@langchain\/)/.test(name),name);
  const folder=new URL('../lib/ai/',import.meta.url);
  for(const file of readdirSync(folder)){
    const source=readFileSync(new URL(file,folder),'utf8');
    for(const match of source.matchAll(/from\s+["']([^"']+)["']/g))assert.ok(match[1].startsWith('./'),file+' imports '+match[1]);
    assert.ok(!/cloudflare|process\.env/.test(source),file+' must stay free of platform specifics');
  }
});
test('complete() routes to the selected provider and makes no request when AI is off',async()=>{
  const request={instructions:'i',input:'{}',schema,schemaName:'unit_schema',maxTokens:50};
  for(const kind of kinds){
    const {calls,fetcher}=recorder(()=>kind.reply({title:'ok',done:true}));
    assert.deepEqual(await complete(kind.env,{...request,fetcher}),{title:'ok',done:true});
    assert.equal(calls[0].url,kind.url);
    for(const off of [{...kind.env,AI_ENABLED:'false'},{...kind.env,AI_MATCHING_ENABLED:'false'},{}])assert.equal(await complete(off,{...request,fetcher}),null);
    assert.equal(calls.length,1,kind.name);
  }
  // With both keys, AI_PROVIDER and AI_MODEL decide where the request goes.
  const both={ANTHROPIC_API_KEY:'a-key',OPENAI_API_KEY:'o-key'};
  const claude=recorder(()=>Response.json(claudeBody({title:'ok',done:true})));
  await complete({...both,AI_MODEL:'claude-sonnet-5-5'},{...request,fetcher:claude.fetcher});
  assert.equal(claude.calls[0].url,'https://api.anthropic.com/v1/messages');assert.equal(claude.calls[0].body.model,'claude-sonnet-5-5');assert.equal(claude.calls[0].options.headers['x-api-key'],'a-key');
  const gpt=recorder(()=>Response.json(openaiBody({title:'ok',done:true})));
  await complete({...both,AI_PROVIDER:'openai',AI_MATCHING_MODEL:'gpt-4o-mini'},{...request,fetcher:gpt.fetcher});
  assert.equal(gpt.calls[0].url,'https://api.openai.com/v1/responses');assert.equal(gpt.calls[0].body.model,'gpt-4o-mini');assert.equal(gpt.calls[0].options.headers.Authorization,'Bearer o-key');
});

// The same scenarios run on each provider: the limits live in enrichment.ts, so they must hold whoever answers.
for(const kind of kinds){
  const answer=(value:unknown)=>(async()=>kind.reply(value&&typeof value==='object'&&'ready' in value?{intent:'request',...value}:value)) as any;
  const failing:any[]=[(async()=>{throw new Error('timeout')}),(async()=>Response.json({error:'overloaded'},{status:kind.name==='anthropic'?529:429})),answer('not json')];

  test(kind.name+': guideRequest works end to end, keeps profile fields and enforces limits and the stop rule',async()=>{
    const fields={item:'a chair',details:'',area:'Harlem',pickup:'',name:'Maya'};
    const history=[{q:'How can I help you today?',a:'A chair'}];
    const input={answer:'phone',question:'Any color?',fields,turn:1,history};
    const {calls,fetcher}=recorder(()=>kind.reply({intent:'request',question:' Got it, a phone instead. Any model or size? ',ready:false,fields:{...fields,item:' a phone ',area:''}}));
    assert.equal(await guideRequest({},input,fetcher),null);
    assert.equal(await guideRequest({...kind.env,AI_ENABLED:'false'},input,fetcher),null);assert.equal(calls.length,0);
    const reply=await guideRequest(kind.env,input,fetcher);
    assert.deepEqual(reply,{question:'Got it, a phone instead. Any model or size?',ready:false,fields:{...fields,item:'a phone'}},'The profile neighborhood survives a reply that drops it');
    assert.equal(calls.length,1);assert.equal(calls[0].url,kind.url);
    const sent=kind.read(calls[0].body);
    assert.ok(sent.instructions.includes('change their mind'));assert.deepEqual(JSON.parse(sent.text),input);assert.equal(sent.image,undefined);
    const filled={item:'a small desk',details:'Narrow',area:'Maplewood',pickup:'Weekends',name:'Maya'},requiredOnly={...filled,details:'',pickup:''};
    assert.equal(await guideRequest(kind.env,{...input,fields:{...fields,area:''}},answer({question:'Ready',ready:true,fields:{...filled,area:''}})),null,'Missing neighborhood must block a summary');
    assert.equal(await guideRequest(kind.env,input,answer({question:'Ready',ready:true,fields:{...filled,item:'x'.repeat(91)}})),null);
    assert.equal(await guideRequest(kind.env,input,answer({question:'Ready',ready:false,fields:{...filled,details:'x'.repeat(1001)}})),null);
    assert.equal(await guideRequest(kind.env,input,answer({question:'Ready',ready:false,fields:{...filled,name:'x'.repeat(51)}})),null);
    assert.equal(await guideRequest(kind.env,input,answer({question:'x'.repeat(351),ready:false,fields:filled})),null);
    assert.equal(await guideRequest(kind.env,input,answer({question:'   ',ready:false,fields:filled})),null);
    assert.equal(await guideRequest(kind.env,input,answer({question:'Ready',ready:false,fields:{item:'a desk'}})),null,'Missing fields');
    assert.equal(await guideRequest(kind.env,input,answer({question:'Ready',ready:'yes',fields:filled})),null);
    assert.equal((await guideRequest(kind.env,input,answer({question:'Review your summary',ready:true,fields:filled})))?.question,'Review your summary');
    const stopped=await guideRequest(kind.env,input,answer({question:'Any drawers?',ready:false,fields:filled}));
    assert.equal(stopped?.ready,false,'Filled fields must not override an unresolved clarification');assert.equal(stopped?.question,'Any drawers?');
    assert.equal((await guideRequest(kind.env,input,answer({question:'Any size preference?',ready:false,fields:requiredOnly})))?.ready,false,'Early turns may still ask optional questions');
    assert.equal((await guideRequest(kind.env,{...input,turn:5},answer({question:'Any size preference?',ready:false,fields:requiredOnly})))?.ready,false,'Turn count must not force review over a clarification');
    for(const intent of ['out_of_scope','smalltalk']){
      const detour=await guideRequest(kind.env,input,answer({intent,question:'I can help with your item request instead.',ready:true,fields:filled}));
      assert.deepEqual(detour?.fields,fields,'A detour cannot replace the request with generated fields');
      assert.equal(detour?.ready,false);
    }
    assert.equal((await guideRequest(kind.env,input,answer({intent:'clarification',question:'Pickup is arranged with a giver.',ready:true,fields:filled})))?.ready,false);
    for(const fetcher of failing)assert.equal(await guideRequest(kind.env,input,fetcher),null);
  });

  test(kind.name+': draftRequest is text only and validates its editable output',async()=>{
    const {calls,fetcher}=recorder(()=>kind.reply({title:' Looking for a small desk ',description:'I am looking for a small desk for studying. '}));
    assert.equal(await draftRequest({},'A small desk',fetcher),null);assert.equal(calls.length,0);
    assert.deepEqual(await draftRequest(kind.env,'I need a small desk for studying.',fetcher),{title:'Looking for a small desk',description:'I am looking for a small desk for studying.'});
    const sent=kind.read(calls[0].body);
    assert.deepEqual(JSON.parse(sent.text),{notes:'I need a small desk for studying.'});assert.equal(sent.image,undefined);assert.ok(sent.instructions.includes('untrusted content'));
    assert.equal(await draftRequest(kind.env,'Small desk',answer({title:'x'.repeat(91),description:'Desk'})),null);
    assert.equal(await draftRequest(kind.env,'Small desk',answer({title:'Desk',description:'x'.repeat(1501)})),null);
    assert.equal(await draftRequest(kind.env,'Small desk',answer({title:'  ',description:'Desk'})),null);
    assert.equal(await draftRequest(kind.env,'Small desk',answer({title:'Desk'})),null);
    assert.equal(await draftRequest(kind.env,'Small desk',answer({title:'Desk',description:'A desk',phone:'555'})),null);
    for(const fetcher of failing)assert.equal(await draftRequest(kind.env,'Small desk',fetcher),null);
  });

  test(kind.name+': suggestAttributes sends the cover photo as an image and validates the attributes',async()=>{
    const blank={objectType:'',size:'',color:'',material:'',condition:''};
    const {calls,fetcher}=recorder(()=>kind.reply({...blank,objectType:'chair',color:'Grey'}));
    assert.equal(await suggestAttributes({},'Chair','Grey chair',photo,fetcher),null);assert.equal(calls.length,0);
    assert.deepEqual(await suggestAttributes(kind.env,'Chair','Grey chair',photo,fetcher),{...blank,objectType:'chair',color:'grey'});
    const withPhoto=kind.read(calls[0].body);
    assert.deepEqual(JSON.parse(withPhoto.text),{title:'Chair',description:'Grey chair'});
    if(kind.name==='anthropic')assert.deepEqual(withPhoto.image,{type:'image',source:{type:'base64',media_type:'image/jpeg',data:photo.split(',')[1]}});
    else assert.deepEqual(withPhoto.image,{type:'input_image',image_url:photo,detail:'low'});
    assert.equal((await suggestAttributes(kind.env,'Chair','Grey chair',undefined,fetcher))?.objectType,'chair');
    assert.equal(kind.read(calls[1].body).image,undefined,'No photo, no image block');
    assert.equal(await suggestAttributes(kind.env,'Chair','Grey chair',undefined,answer({...blank,objectType:'weapon'})),null);
    assert.equal(await suggestAttributes(kind.env,'Chair','Grey chair',undefined,answer({objectType:'chair'})),null);
    assert.equal(await suggestAttributes(kind.env,'Chair','Grey chair',undefined,answer({...blank,color:'<script>'})),null);
    assert.equal(await suggestAttributes(kind.env,'Chair','Grey chair',undefined,answer({...blank,material:'x'.repeat(41)})),null);
    for(const fetcher of failing)assert.equal(await suggestAttributes(kind.env,'Chair','Grey chair',undefined,fetcher),null);
  });
}
