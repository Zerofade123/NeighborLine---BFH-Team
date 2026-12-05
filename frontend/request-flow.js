/* Paid AI stays off. The guided demo uses fixed questions and optional browser speech. */
(function(root){
  const questions=[
    {key:'item',question:'What item would make home a little easier?',hint:'Name one item, for example a small desk or a reading chair.',max:90,required:true},
    {key:'details',question:'What should a neighbor know about the item you need?',hint:'Size, preferences or anything essential. You can skip this if you are flexible.',max:1000},
    {key:'area',question:'Which neighborhood should we look in?',hint:'A neighborhood name only. Keep your exact address private.',max:60,required:true},
    {key:'pickup',question:'Do you have any pickup preferences?',hint:'For example, weekends or needing help lifting. You can arrange this privately later.',max:240},
    {key:'name',question:'What first name would you like neighbors to see?',hint:'Only a first name, not your phone number or full contact details.',max:50,required:true}
  ];
  const emptyAttributes={objectType:'',size:'',color:'',material:'',condition:''};
  function cleanItem(value){return String(value||'').trim().replace(/^(?:i(?:’m|'m| am)?\s+looking for|looking for|i\s+(?:need|want|would like))\s+(?:an?\s+)?/i,'').replace(/[.!?]+$/,'').trim()}
  function buildDraft(answers,base={}){
    const item=cleanItem(answers.item);
    const error=!item?'Tell us which item you need.':!String(answers.area||'').trim()?'Add your neighborhood.':!String(answers.name||'').trim()?'Add a first name.':'';
    if(error)return {error};
    for(const q of questions)if(String(answers[q.key]||'').trim().length>q.max)return {error:'Please shorten your '+q.key+' answer.'};
    const details=String(answers.details||'').trim(),description=['I’m looking for '+item+'.',details&&details[0].toUpperCase()+details.slice(1)].filter(Boolean).join(' ');
    return {draft:{...base,title:('Looking for '+item).slice(0,90),description,area:String(answers.area).trim(),name:String(answers.name).trim(),pickup:String(answers.pickup||'').trim()||'Pickup to be agreed privately.',kind:'request',category:'furniture',condition:'Not applicable',photos:[],callOptIn:false,attributes:{...emptyAttributes},requestEntryMode:'guided',requestAnswers:{...answers}}};
  }
  function answersFrom(value={}){
    if(value.requestEntryMode==='guided'&&value.requestAnswers)return {...value.requestAnswers};
    return {item:cleanItem(value.title),details:value.description||'',area:value.area||'',pickup:value.pickup==='Pickup to be agreed privately.'?'':value.pickup||'',name:value.name||session?.name||''};
  }
  let working={},answers={},index=0,recognition=null,aiMode=false,aiQuestion='',aiTurns=0;
  function cleanup(){recognition?.dispose();recognition=null;try{root.speechSynthesis?.cancel()}catch{}}
  function readAloud(text,status){
    cleanup();
    if(!root.speechSynthesis||!root.SpeechSynthesisUtterance){if(status)status.textContent='Read-aloud is unavailable here. The question is shown above.';return}
    const utterance=new root.SpeechSynthesisUtterance(text);utterance.lang=root.navigator?.language||'en-US';
    utterance.onerror=()=>{if(status?.isConnected)status.textContent='Read-aloud could not start. You can read the question above.'};
    root.speechSynthesis.speak(utterance);
  }
  function open(value={}){
    working={...value,photos:[],kind:'request'};
    show('<div class="dialog-intro"><span class="eyebrow">A REQUEST, YOUR WAY</span><h2>How would you like to start?</h2><p>Tell us what would help your home. Both paths end with a summary you can edit before publishing.</p></div><div class="request-paths"><button class="request-path" id="choose-talk"><span class="path-icon">'+icon('volume')+'</span><span><b>Talk to Ayllo</b><small>Answer one question at a time. Speak or type your answers.</small><em>Guided demo · live AI is off</em></span></button><button class="request-path" id="choose-type"><span class="path-icon">'+icon('books')+'</span><span><b>Type it myself</b><small>Write your request at your own pace.</small><em>Simple form · no photos</em></span></button></div><div class="notice">Your draft stays on this device until you publish. Paid AI, phone calls and verification texts are off. The guided demo follows fixed questions; it is not a live AI conversation.</div>','Ask for an item');
    if(!session&&aiConfigured){$('#choose-talk em').textContent='Live AI · sign in to use it';$('#modal-content .notice').textContent='Sign in to talk with the live AI. Without signing in you can try the guided demo, which asks fixed questions. Nothing is published until you review and confirm.'}
    if(session&&root.aylloCommunity?.aiReady?.()){$('#choose-talk em').textContent='Live AI available · optional';$('#modal-content .notice').textContent='Live AI is available after your explicit consent. You can also use the guided demo without a paid AI call. Nothing is published until you review and confirm.'}
    $('#choose-talk').onclick=()=>start(working);
    $('#choose-type').onclick=()=>{draft={...working,requestEntryMode:'typed'};delete draft.requestAnswers;composerMode='request';draftPhotos=[];renderComposer()};
  }
  function start(value={}){
    working={...value};answers=answersFrom(value);index=0;aiMode=false;aiTurns=0;
    if(!session&&aiConfigured){show('<div class="dialog-intro"><h2>Talk to Ayllo.</h2><p>Sign in to have a real conversation with Ayllo’s AI. It asks follow-up questions and writes your request summary for you.</p></div><a class="button primary wide" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in to talk with Ayllo</a><button class="text-button" id="guided-without-signin">Try the guided demo without signing in</button>','Talk to Ayllo');$('#guided-without-signin').onclick=()=>renderQuestion();return}
    if(!session||!root.aylloCommunity?.aiReady?.()){renderQuestion();return}
    show('<div class="dialog-intro"><h2>Talk to Ayllo.</h2><p>Ayllo can ask follow-up questions and turn your answers into a request summary. You stay in control of publishing.</p></div><div class="notice">Live AI sends the current question, your answer and the request details understood so far to OpenAI. Do not share private contact details. Browser voice transcription is optional and needs separate consent.</div><button class="button primary" id="live-ai-start">Agree and start AI conversation</button><p id="live-ai-status" role="status"></p><button class="text-button" id="live-ai-demo">Use the guided demo instead</button>','Talk to Ayllo');
    $('#live-ai-start').onclick=()=>{aiMode=true;advanceAI('','')};
    $('#live-ai-demo').onclick=()=>{aiMode=false;renderQuestion()};
  }
  async function advanceAI(answer,question){
    const marker=$('#guide-answer-form')||$('#live-ai-start');
    const status=$('#guide-status')||$('#live-ai-status'),button=$('#guide-next')||$('#live-ai-start');
    if(aiTurns>7){status.textContent='This conversation reached its turn limit. Continue with the guided demo or switch to typing.';return}
    button.disabled=true;status.textContent='Ayllo is thinking about your answer…';
    try{
      const fields=Object.fromEntries(questions.map(q=>[q.key,String(answers[q.key]||'')]));
      const data=await send('enrichment',{action:'request-conversation',answer,question,fields,turn:aiTurns,consent:true});
      if(!marker.isConnected)return;
      if(!data.turn){status.textContent=data.message;return}
      answers=data.turn.fields;aiQuestion=data.turn.question;aiTurns++;
      if(data.turn.ready){const result=buildDraft(answers,working);if(result.error){status.textContent=result.error;return}draft=result.draft;draftPhotos=[];composerMode='request';draftStore(draft).catch(()=>{});renderReview()}
      else renderQuestion();
    }catch(error){if(marker.isConnected)status.textContent=error.message+' Your answer is still here. You can use the guided demo or switch to typing.'}
    finally{if(marker.isConnected)button.disabled=false}
  }
  function renderQuestion(){
    const q=aiMode?{key:'reply',question:aiQuestion,hint:'Answer in your own words. If a detail is optional, you can say “skip” or “flexible”.',max:1000,required:true}:questions[index];
    const understood=[answers.item?'Item: '+answers.item:'',answers.area?'Neighborhood: '+answers.area:''].filter(Boolean);
    show('<div class="guide-topline"><span class="eyebrow">TALK TO AYLLO</span><span class="guide-demo">Guided demo · AI off</span></div><div class="guide-progress" aria-label="Question '+(index+1)+' of '+questions.length+'"><span style="width:'+((index+1)/questions.length*100)+'%"></span></div><p class="guide-step">Question '+(index+1)+' of '+questions.length+'</p><div class="guide-question"><span class="guide-avatar">a</span><div><h2>'+esc(q.question)+'</h2><p>'+esc(q.hint)+'</p><button class="text-button" id="read-question">Hear this question</button></div></div><form id="guide-answer-form"><label class="field">Your answer<textarea id="guide-answer" name="answer" maxlength="'+q.max+'" '+(q.required?'required':'')+' placeholder="'+(q.required?'Type here, or use the microphone below.':'Optional. Type, speak, or choose Skip.')+'">'+esc(answers[q.key]||'')+'</textarea></label><details class="guide-voice-options"><summary>Answer with your voice</summary><label class="check-field"><input id="guide-voice-consent" type="checkbox"><span><b>Use my microphone for this answer</b><small>Your browser’s speech provider may process the audio. Ayllo stores only the text you publish, not a recording.</small></span></label><button class="button outline" type="button" id="guide-dictate">Speak my answer</button><button class="text-button" type="button" id="guide-stop" hidden>Stop listening</button></details><p class="guide-status" id="guide-status" role="status"></p><p class="form-error" id="guide-error" role="alert" hidden></p><div class="form-actions"><button type="button" class="button outline" id="guide-back">'+(index?'Previous':'Choose another way')+'</button><div class="guide-next">'+(!q.required?'<button type="button" class="text-button" id="guide-skip">Skip</button>':'')+'<button class="button primary" id="guide-next">'+(index===questions.length-1?'Review my summary':'Continue')+'</button></div></div></form><aside class="guide-understood"><b>What I’ve understood</b><p>'+ (understood.length?understood.map(esc).join('<br>'):'Your summary will grow as you answer. Nothing has been published.')+'</p><button class="text-button" id="guide-type">Switch to typing</button></aside>','Guided request');
    const form=$('#guide-answer-form'),field=$('#guide-answer'),status=$('#guide-status');
    if(aiMode){$('.guide-demo').textContent='Live AI conversation';$('.guide-step').textContent='Conversation · Answer '+aiTurns;$('.guide-progress').setAttribute('aria-label','AI conversation in progress');$('#guide-back').textContent='Choose another way';$('#guide-next').textContent='Send answer';const fallback=document.createElement('button');fallback.type='button';fallback.className='text-button';fallback.textContent='Continue with the guided demo';fallback.onclick=()=>{aiMode=false;index=0;renderQuestion()};$('.guide-understood').append(fallback)}
    function save(){if(!aiMode)answers[q.key]=field.value.trim()}
    function keepDraft(){const result=buildDraft(answers,working);return result.draft||{...working,kind:'request',photos:[],title:answers.item,description:answers.details,area:answers.area,pickup:answers.pickup,name:answers.name,requestEntryMode:'guided',requestAnswers:{...answers}}}
    function next(skip=false){if(aiMode){if(field.value.trim()){cleanup();advanceAI(field.value.trim(),q.question)}return}save();cleanup();if(skip)answers[q.key]='';if(q.required&&!answers[q.key])return;if(index<questions.length-1){index++;renderQuestion();return}const result=buildDraft(answers,working);if(result.error){$('#guide-error').hidden=false;$('#guide-error').textContent=result.error;return}draft=result.draft;draftPhotos=[];composerMode='request';draftStore(draft).catch(()=>{});renderReview()}
    form.onsubmit=e=>{e.preventDefault();next()};
    $('#guide-skip')?.addEventListener('click',()=>next(true));
    $('#guide-back').onclick=()=>{save();if(!aiMode&&index){index--;renderQuestion()}else open(keepDraft())};
    $('#guide-type').onclick=()=>{save();draft={...keepDraft(),requestEntryMode:'typed'};delete draft.requestAnswers;draftPhotos=[];renderComposer()};
    $('#read-question').onclick=()=>readAloud(q.question+' '+q.hint,status);
    const Recognition=root.SpeechRecognition||root.webkitSpeechRecognition;
    const startButton=$('#guide-dictate'),stopButton=$('#guide-stop'),nextButton=$('#guide-next');
    if(!Recognition){startButton.disabled=true;status.textContent='Microphone transcription is not available in this browser. You can type every answer.'}
    function prepareRecognition(){
      recognition=root.aylloRequestAssist.createDictation({Recognition,maxLength:q.max,isCurrent:()=>form.isConnected,onText:text=>{field.value=text},onStatus:text=>{if(form.isConnected)status.textContent=text},onState:listening=>{field.readOnly=listening;nextButton.disabled=listening;startButton.hidden=listening;stopButton.hidden=!listening}});
    }
    startButton.onclick=()=>{if(!$('#guide-voice-consent').checked){status.textContent='Agree to microphone transcription first, or type your answer.';$('#guide-voice-consent').focus();return}cleanup();prepareRecognition();recognition.start(field.value)};
    stopButton.onclick=()=>recognition?.stop();
  }
  function summary(value){
    return '<section class="request-summary"><span class="eyebrow">YOUR REQUEST SUMMARY</span><h2>'+esc(value.title)+'</h2><p class="summary-description">'+esc(value.description)+'</p><dl><div><dt>Neighborhood</dt><dd>'+esc(value.area)+'</dd></div><div><dt>Pickup preferences</dt><dd>'+esc(value.pickup||'To be agreed privately')+'</dd></div><div><dt>Shared as</dt><dd>'+esc(value.name)+'</dd></div></dl><p class="card-summary">Your title, description, neighborhood and first name will be public. No photo, recording or conversation transcript is published.</p></section><label class="check-field summary-confirm"><input type="checkbox" id="request-summary-confirm"><span><b>This summary is correct and ready to share.</b><small>Review the words and keep exact addresses and phone numbers private.</small></span></label>';
  }
  root.aylloRequestFlow={open,start,cleanup,summary,buildDraft,questions};
})(window);
