// Run explicitly with server-side env loaded. Updates the existing assistant's
// decision instructions only; never enables calling, changes destinations or dials.
const {VAPI_API_KEY:apiKey,VAPI_ASSISTANT_ID:assistantId}=process.env;
if(!apiKey||!assistantId)throw new Error('Configure the existing Vapi assistant credentials first.');
const url='https://api.vapi.ai/assistant/'+encodeURIComponent(assistantId);
const headers={Authorization:'Bearer '+apiKey,'Content-Type':'application/json'};
const response=await fetch(url,{headers,signal:AbortSignal.timeout(10000),redirect:'error'});
if(!response.ok)throw new Error('Cannot read the saved phone assistant.');
const saved=await response.json();
if(!saved.model?.tools?.some(tool=>tool.function?.name==='ayllo_match_decision'))throw new Error('The guarded decision tool is missing. Configure the assistant first.');
const marker='AYLLO_DECISION_CONTRACT_V2';
const messages=(saved.model.messages||[]).filter(message=>!String(message.content).startsWith(marker));
messages.push({role:'system',content:marker+': For both yes and no, confirmedByRecipient must be true and recipientReply must contain the recipient’s actual short answer. Never invent a reply. Questions, unrelated comments, silence, voicemail and hesitation are not consent or a decline; clarify. For no or pause, briefly thank the recipient and say goodbye BEFORE invoking the tool: the server will end the call after accepting it. A pause must be honored even during a connection. The item stays reserved if already accepted; pickup still needs to be arranged in My activity. Never repeat a transfer or claim that pickup happened.'});
const changed=await fetch(url,{method:'PATCH',headers,body:JSON.stringify({model:{...saved.model,messages}}),signal:AbortSignal.timeout(10000),redirect:'error'});
if(!changed.ok)throw new Error('The provider did not accept the updated decision instructions.');
console.log('Updated the existing phone decision contract. No calls were placed and no calling switches changed.');
