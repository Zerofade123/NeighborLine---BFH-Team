/* Talk to Ayllo: a hands-free voice conversation.
   Ayllo speaks a question, the microphone opens on its own, and the answer is sent when the person stops talking.
   With live AI configured and a signed-in user, the server model leads the conversation; otherwise fixed questions do.
   Nothing is published from here: the conversation always ends on the review screen. */
(function(root){
  const questions=[
    {key:'item',question:'How can I help you today? You can ask for anything, like a phone, a coat or a chair.',max:90,required:true},
    {key:'details',question:'Anything a neighbor should know, like the size or color? You can say skip.',max:1000},
    {key:'area',question:'Which neighborhood should I look in? Just the neighborhood, not your address.',max:60,required:true}, // filled from My area, so normally never asked
    {key:'pickup',question:'Any pickup preferences, like weekends or help carrying it? You can say skip.',max:240},
    {key:'name',question:'Last one: what first name should neighbors see?',max:50,required:true}
  ];
  const emptyAttributes={objectType:'',size:'',color:'',material:'',condition:''};
  const skipWords=/^(?:skip|no|nope|none|nothing|flexible|no preference|not really|that'?s it|n\/a|pass)[.!]*$/i;
  const LANG='en-US';
  // "Actually, I need a phone" or "no, a phone instead": the person changed their mind about the item.
  const changeOfMind=/^(?:(?:no|nope|wait|sorry|hmm|oh)[,.! ]+)*(?:actually|instead|i changed my mind|change (?:it|that) to|make (?:it|that))\b[,.! ]*(.+)$/i;
  function cleanItem(value){return String(value||'').trim().replace(/^(?:i(?:’m|'m| am)?\s+looking for|looking for|i\s+(?:need|want|would like))\s+/i,'').replace(/[.!?]+$/,'').trim()}
  function buildDraft(answers,base={}){
    const item=cleanItem(answers.item).replace(/\s+instead$/i,'').replace(/^(A|An|The|Some)\b/,w=>w.toLowerCase());
    const error=!item?'Tell us which item you need.':!String(answers.area||'').trim()?'Add your neighborhood in My area.':!String(answers.name||'').trim()?'Add a first name.':'';
    if(error)return {error};
    for(const q of questions)if(String(answers[q.key]||'').trim().length>q.max)return {error:'Please shorten your '+q.key+' answer.'};
    const details=String(answers.details||'').trim(),description=['I’m looking for '+item+'.',details&&details[0].toUpperCase()+details.slice(1)].filter(Boolean).join(' ');
    return {draft:{...base,title:('Looking for '+item).slice(0,90),description,area:String(answers.area).trim(),name:String(answers.name).trim(),pickup:String(answers.pickup||'').trim()||'Pickup to be agreed privately.',kind:'request',category:(typeof guessCategory==='function'?guessCategory(item+' '+details):'other'),condition:'Not applicable',photos:[],callOptIn:false,attributes:{...emptyAttributes},requestEntryMode:'guided',requestAnswers:{...answers}}};
  }
  function answersFrom(value={}){
    if(value.requestEntryMode==='guided'&&value.requestAnswers)return {...value.requestAnswers};
    return {item:cleanItem(value.title),details:value.description||'',area:value.area||'',pickup:value.pickup==='Pickup to be agreed privately.'?'':value.pickup||'',name:value.name||session?.name||''};
  }

  // Conversation state. `generation` changes on every cleanup, so late callbacks from a closed chat do nothing.
  let working={},answers={},brain='script',index=0,turns=0,lastQuestion='',phase='idle',micBlocked=false,history=[];
  let recognition=null,listenTimer=null,speechTimer=null,generation=0;
  const Recognition=()=>root.SpeechRecognition||root.webkitSpeechRecognition;
  const canSpeak=()=>!!(root.speechSynthesis&&root.SpeechSynthesisUtterance);

  function cleanup(){
    generation++;
    clearTimeout(listenTimer);clearTimeout(speechTimer);
    const previous=recognition;recognition=null;
    if(previous){previous.onresult=previous.onerror=previous.onend=null;try{previous.abort()}catch{}}
    try{root.speechSynthesis?.cancel()}catch{}
  }

  function open(value={}){
    working={...value,photos:[],kind:'request'};
    const live=session&&root.aylloCommunity?.aiReady?.();
    show('<div class="dialog-intro"><h2>How would you like to ask?</h2><p>Both end with a short summary you check before anything is published.</p></div><div class="request-paths"><button class="request-path" id="choose-talk"><span class="path-icon">'+icon('mic')+'</span><span><b>Talk to Ayllo</b><small>Just say what you need. Ayllo asks a few questions out loud.</small><em>'+(live?'Live AI · voice':!session&&aiConfigured?'Live AI · sign in to use it':'Voice · set questions')+'</em></span></button><button class="request-path" id="choose-type"><span class="path-icon">'+icon('books')+'</span><span><b>Type it myself</b><small>Fill in a short form at your own pace.</small><em>Simple form · no photos</em></span></button></div>','Ask for an item');
    $('#choose-talk').onclick=()=>start(working);
    $('#choose-type').onclick=()=>toForm();
  }

  function start(value={}){
    // A conversation always starts fresh; only the first name carries over. Saved drafts stay available in the form.
    working={...value};answers={item:'',details:'',area:session?.area||'',pickup:'',name:answersFrom(value).name||''};
    if(!session&&aiConfigured){
      show('<div class="talk-intro"><span class="talk-orb static" aria-hidden="true">'+icon('mic')+'</span><h2>Talk to Ayllo</h2><p>Sign in to have a real conversation with Ayllo’s AI. It asks follow-up questions and writes your request for you.</p><a class="button primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in to talk with Ayllo</a><button class="text-button" id="talk-without-signin">Try it with set questions, no sign-in</button></div>','Talk to Ayllo');
      $('#talk-without-signin').onclick=()=>intro('script');return;
    }
    intro(session&&root.aylloCommunity?.aiReady?.()?'ai':'script');
  }

  // One tap starts everything: the tap is the consent, and browsers need it to open the microphone and play speech.
  function intro(mode){
    brain=mode;
    const voice=!!Recognition();
    const needsArea=!answers.area;
    show('<div class="talk-intro"><span class="talk-orb static" aria-hidden="true">'+icon('mic')+'</span><h2>Talk to Ayllo</h2><p>'+(voice?'Ask for anything you need, like a phone, a coat or a chair. Ayllo asks a few questions out loud: just answer by speaking, like a phone call.':'Ask for anything you need. Voice isn’t available in this browser, so you can type your answers in the chat.')+'</p>'+(needsArea?'<form class="talk-area" id="talk-area"><p class="talk-area-title"><b>First, where are you?</b> Set it once'+(session?', it’s saved in My corner':'')+'. Ayllo will never ask again.</p>'+areaFields()+'<p class="form-error" id="talk-area-error" role="alert" hidden></p></form>':'<p class="talk-where">'+icon('pin')+' Looking near <b>'+esc(answers.area)+'</b> · '+esc(radiusLabel(session?.radius).toLowerCase())+(session?' <button class="text-button" id="talk-change-area" type="button">Change</button>':'')+'</p>')+'<p class="small-note">'+(voice?'Your browser turns your voice into text. No recording is kept. ':'')+(mode==='ai'?'The text of your answers is sent to OpenAI so Ayllo can understand them. ':'')+'Don’t share your phone number or address. Nothing is published until you review it.</p><button class="button primary" id="talk-start">'+icon('mic')+(voice?'Start talking':'Start')+'</button><button class="text-button" id="talk-form">Type it myself instead</button></div>','Talk to Ayllo');
    $('#talk-start').onclick=async()=>{
      const form=$('#talk-area');
      if(form){
        const error=$('#talk-area-error');error.hidden=true;
        if(!form.reportValidity())return;
        // Starting the chat right after the click keeps the browser's permission to speak and listen.
        answers.area=form.area.value.trim();saveArea(form).catch(err=>toast('Your area wasn’t saved: '+err.message));
      }
      beginChat();
    };
    $('#talk-change-area')?.addEventListener('click',()=>openArea(()=>start(working)));
    $('#talk-form').onclick=()=>toForm();
  }

  function beginChat(){
    show('<div class="talk" data-phase="idle"><div class="talk-top"><span class="talk-badge '+(brain==='ai'?'':'script')+'" id="talk-badge">'+(brain==='ai'?'Live AI':'Set questions')+'</span><button class="text-button" id="talk-to-form">Use the form instead</button></div><div class="talk-chips" id="talk-chips"></div><div class="talk-log" id="talk-log" aria-live="polite"></div><div class="talk-dock"><button class="talk-orb" id="talk-orb" type="button" aria-label="Talk">'+icon('mic')+'</button><p class="talk-status" id="talk-status" role="status"></p><form class="talk-type" id="talk-type"><label class="sr-only" for="talk-input">Your answer</label><input id="talk-input" autocomplete="off" maxlength="1000" placeholder="Or type your answer"><button class="icon-button" aria-label="Send answer">'+icon('arrow')+'</button></form></div></div>','Talk to Ayllo');
    micBlocked=!Recognition();turns=0;index=0;history=[];
    $('#talk-to-form').onclick=()=>toForm();
    $('#talk-orb').onclick=onOrb;
    $('#talk-type').onsubmit=e=>{e.preventDefault();const input=$('#talk-input'),text=input.value.trim();if(!text||phase==='thinking')return;input.value='';stopVoice();bubble('user',text);answer(text)};
    renderChips();
    const hello=answers.name?'Hi '+answers.name+'! ':'Hi! ';
    if(brain==='ai'){ask(hello+'How can I help you today? You can ask for anything, like a phone, a coat or a chair.');return}
    index=nextIndex(0);
    if(index>=questions.length){finish();return}
    ask(hello+questions[index].question);
  }

  // ---- Chat building blocks ----
  function setPhase(next,status){
    phase=next;const talk=$('.talk');if(!talk)return;
    talk.dataset.phase=next;
    $('#talk-status').textContent=status??({listening:'Listening… tap when you’re done',speaking:'Ayllo is speaking · tap to skip',thinking:'Ayllo is thinking…',idle:micBlocked?'Type your answer below':'Tap the microphone to answer'})[next];
    $('#talk-orb').setAttribute('aria-label',({listening:'Stop listening and send',speaking:'Skip and answer now',thinking:'Please wait',idle:'Start talking'})[next]);
  }
  function bubble(who,text){
    const log=$('#talk-log');if(!log)return null;
    const row=document.createElement('div');row.className='bubble-row '+who;
    if(who==='ai')row.innerHTML='<span class="guide-avatar" aria-hidden="true">a</span>';
    const p=document.createElement('p');p.className='bubble';p.textContent=text;row.append(p);log.append(row);
    row.scrollIntoView({block:'nearest',behavior:'smooth'});
    return p;
  }
  function renderChips(){
    const host=$('#talk-chips');if(!host)return;
    host.innerHTML=[['item','Item'],['area','Near'],['pickup','Pickup'],['name','Name']].filter(([k])=>answers[k]).map(([k,label])=>'<span><b>'+label+':</b> '+esc(String(answers[k]).slice(0,40))+'</span>').join('');
  }
  function ask(text){lastQuestion=text;bubble('ai',text);speak(text,listen)}
  function speak(text,then){
    const gen=generation;let done=false;
    const finish=()=>{if(done||gen!==generation)return;done=true;clearTimeout(speechTimer);then()};
    if(!canSpeak()){finish();return}
    try{root.speechSynthesis.cancel()}catch{}
    const utterance=new root.SpeechSynthesisUtterance(text);utterance.lang=LANG;utterance.rate=1.02;
    const voices=root.speechSynthesis.getVoices().filter(v=>v.lang?.startsWith('en'));
    utterance.voice=voices.find(v=>/natural|google us|samantha|aria|jenny/i.test(v.name))||voices.find(v=>v.lang===LANG)||null;
    utterance.onend=finish;utterance.onerror=finish;
    setPhase('speaking');
    // Some browsers never fire onend; never leave the person waiting.
    speechTimer=setTimeout(finish,Math.max(4000,text.length*95));
    root.speechSynthesis.speak(utterance);
  }
  function stopVoice(){
    clearTimeout(listenTimer);
    const previous=recognition;recognition=null;
    if(previous){previous.onresult=previous.onerror=previous.onend=null;try{previous.abort()}catch{}}
    try{root.speechSynthesis?.cancel()}catch{}
  }
  function listen(){
    if(!$('.talk'))return;
    if(micBlocked){setPhase('idle');$('#talk-input')?.focus();return}
    const R=Recognition(),gen=generation;let heard='',live=null,failed='';
    let current;try{current=new R()}catch{micBlocked=true;setPhase('idle');return}
    recognition=current;
    current.lang=LANG;current.continuous=false;current.interimResults=true;current.maxAlternatives=1;
    current.onresult=e=>{
      if(gen!==generation)return;
      heard=Array.from(e.results).map(r=>r[0].transcript).join('').trim();
      if(!heard)return;
      if(!live){live=bubble('user',heard);live?.classList.add('pending')}else live.textContent=heard;
    };
    current.onerror=e=>{
      if(gen!==generation)return;
      if(e.error==='not-allowed'||e.error==='service-not-allowed'){micBlocked=true;failed='The microphone is blocked. Allow it in your browser’s address bar, or type below.'}
      else if(e.error==='no-speech')failed='I didn’t hear anything. Tap the microphone and try again.';
      else if(e.error==='audio-capture'){micBlocked=true;failed='No microphone was found. You can type your answer below.'}
      else if(e.error==='network'){micBlocked=true;failed='The browser’s speech service is unavailable. You can type your answer below.'}
      else if(e.error!=='aborted')failed='Listening stopped. Tap the microphone to try again.';
    };
    current.onend=()=>{
      if(gen!==generation||recognition!==current)return;
      recognition=null;clearTimeout(listenTimer);
      if(heard){live?.classList.remove('pending');answer(heard.slice(0,1000));return}
      live?.closest('.bubble-row')?.remove();
      setPhase('idle',failed||undefined);
      if(micBlocked)$('#talk-input')?.focus();
    };
    try{current.start();setPhase('listening');listenTimer=setTimeout(()=>{try{current.stop()}catch{}},30000)}
    catch{recognition=null;setPhase('idle','The microphone could not start. Tap to try again, or type below.')}
  }
  function onOrb(){
    if(phase==='speaking'){try{root.speechSynthesis.cancel()}catch{}return} // the speech callback then opens the microphone
    if(phase==='listening'){try{recognition?.stop()}catch{}return}
    if(phase==='thinking')return;
    if(micBlocked){$('#talk-input')?.focus();return}
    listen();
  }

  // ---- The two brains ----
  function answer(text){if(brain==='ai')aiTurn(text);else scriptTurn(text)}
  function nextIndex(from){let i=from;while(i<questions.length&&String(answers[questions[i].key]||'').trim())i++;return i}
  function scriptTurn(text){
    const q=questions[index];if(!q){finish();return}
    const change=q.key!=='item'&&text.trim().match(changeOfMind);
    if(change&&cleanItem(change[1])){
      answers.item=cleanItem(change[1]).replace(/\s+instead$/i,'').slice(0,90);answers.details='';renderChips();
      index=nextIndex(1);ask('Got it, '+answers.item+' instead. '+questions[index].question);return;
    }
    const skip=skipWords.test(text.trim());
    if(q.required&&skip){ask('I need this one to find a match. '+q.question);return}
    answers[q.key]=skip?'':(q.key==='item'?cleanItem(text):text).slice(0,q.max);
    renderChips();
    index=nextIndex(index+1);
    if(index>=questions.length){finish();return}
    ask(['Got it. ','Thanks. ','Okay. '][index%3]+questions[index].question);
  }
  async function aiTurn(text){
    if(turns>7){finish();return}
    const gen=generation;setPhase('thinking');
    try{
      const fields=Object.fromEntries(questions.map(q=>[q.key,String(answers[q.key]||'')]));
      const data=await send('enrichment',{action:'request-conversation',answer:text,question:lastQuestion,fields,turn:turns,consent:true,history:history.slice(-14)});
      if(gen!==generation)return;
      if(!data.turn){toScript(data.message);return}
      // The model sees the whole conversation, so it can tell when the person changes their mind.
      history.push({q:lastQuestion.slice(0,350),a:text.slice(0,1000)});
      answers={...answers,...data.turn.fields};turns++;renderChips();
      if(data.turn.ready){finish();return}
      ask(data.turn.question);
    }catch(error){if(gen===generation)toScript(error.message)}
  }
  function toScript(reason){
    brain='script';
    const badge=$('#talk-badge');if(badge){badge.textContent='Set questions';badge.classList.add('script')}
    bubble('note','Live AI couldn’t answer'+(reason?': '+reason:'.')+' I’ll continue with a few set questions.');
    index=nextIndex(0);
    if(index>=questions.length){finish();return}
    ask(questions[index].question);
  }
  function finish(){
    const result=buildDraft(answers,working);
    if(result.error){brain='script';index=nextIndex(0);if(index<questions.length){ask('Almost done. '+questions[index].question);return}}
    if(!result.draft){setPhase('idle',result.error);return}
    draft=result.draft;draftPhotos=[];composerMode='request';draftStore(draft).catch(()=>{});
    const line='Thanks! Here’s your request. Check it, then publish when you’re ready.';
    bubble('ai',line);speak(line,()=>renderReview());
  }
  function keepDraft(){const result=buildDraft(answers,working);return result.draft||{...working,kind:'request',photos:[],title:answers.item||'',description:answers.details||'',area:answers.area||'',pickup:answers.pickup||'',name:answers.name||'',requestAnswers:{...answers}}}
  function toForm(){draft={...keepDraft(),requestEntryMode:'typed'};delete draft.requestAnswers;composerMode='request';draftPhotos=[];renderComposer()}

  function summary(value){
    return '<section class="request-summary"><span class="eyebrow">YOUR REQUEST SUMMARY</span><h2>'+esc(value.title)+'</h2><p class="summary-description">'+esc(value.description)+'</p><dl><div><dt>Neighborhood</dt><dd>'+esc(value.area)+(session?.area&&session.area===value.area&&Number(session.radius)>0?' · within '+esc(session.radius)+' mi':'')+'</dd></div><div><dt>Pickup preferences</dt><dd>'+esc(value.pickup||'To be agreed privately')+'</dd></div><div><dt>Shared as</dt><dd>'+esc(value.name)+'</dd></div></dl><p class="card-summary">Your title, description, neighborhood and first name will be public. No photo, recording or conversation transcript is published.</p></section><label class="check-field summary-confirm"><input type="checkbox" id="request-summary-confirm"><span><b>This summary is correct and ready to share.</b><small>Review the words and keep exact addresses and phone numbers private.</small></span></label>';
  }
  root.aylloRequestFlow={open,start,cleanup,summary,buildDraft,questions,skipWords,changeOfMind,cleanItem};
})(window);
