/* Optional browser dictation. Ayllo stores text, never audio. */
(function(root){
  function createDictation({Recognition,onText,onStatus,onState,isCurrent=()=>true,maxLength=1500,timeout=60000}){
    let recognition=null,timer=null;
    function dispose(){
      clearTimeout(timer);timer=null;
      const previous=recognition;recognition=null;
      if(previous){previous.onresult=previous.onerror=previous.onend=previous.onstart=null;try{previous.abort()}catch{}}
      onState(false);
    }
    function start(initial=''){
      dispose();
      if(!Recognition){onStatus('Dictation is not supported here. You can type your request.');return}
      let current;try{current=new Recognition()}catch{onStatus('Dictation could not start. You can type your request instead.');return}recognition=current;
      const active=()=>recognition===current&&isCurrent();
      current.lang=root.navigator?.language||'en-US';current.continuous=true;current.interimResults=false;current.maxAlternatives=1;
      current.onstart=()=>{if(!active()){dispose();return}onState(true);onStatus('Listening. Describe the item, size and any preferences. Stop when you’re ready to review.');};
      current.onresult=event=>{
        if(!active())return;
        const parts=[];
        for(let i=0;i<event.results.length;i++)if(event.results[i].isFinal)parts.push(event.results[i][0].transcript);
        if(!parts.length)return;
        const text=[initial.trim(),parts.join(' ').trim()].filter(Boolean).join(initial.trim()?'\n':'');
        onText(text.slice(0,maxLength));
        if(text.length>=maxLength){dispose();onStatus('The description is full. Review and shorten it before publishing.');}
      };
      current.onerror=event=>{
        if(!active())return;
        const messages={'not-allowed':'Microphone permission was not granted. You can type your request.','service-not-allowed':'This browser cannot use its dictation service. You can type instead.','audio-capture':'No working microphone was found. You can type instead.','no-speech':'No speech was detected. Try again or type your request.',network:'The browser’s speech service could not connect. Your existing text is unchanged.'};
        dispose();onStatus(messages[event.error]||'Dictation stopped. Your text is still here to edit.');
      };
      current.onend=()=>{if(!active())return;dispose();onStatus('Dictation finished. Check and edit the words before publishing.');};
      try{onState(true);current.start();timer=setTimeout(()=>{if(active()){dispose();onStatus('Dictation stopped after one minute. Review your text or start again.');}},timeout)}
      catch{dispose();onStatus('Dictation could not start. You can type your request instead.');}
    }
    function stop(){if(!recognition)return;try{recognition.stop()}catch{dispose()}}
    return {start,stop,dispose};
  }
  let active=null;
  function cleanup(){active?.dispose();active=null}
  async function mount(form){
    cleanup();
    const description=form.elements.description;
    const Recognition=root.SpeechRecognition||root.webkitSpeechRecognition;
    const supported=!!Recognition;
    const section=document.createElement('section');section.className='request-assist';
    section.innerHTML='<details class="request-dictation-options"><summary><span>'+icon('volume')+'</span><span>Describe it by voice<small>Optional dictation</small></span></summary><p>Speak in your own words, then check the text before publishing.</p><label class="check-field" '+(!supported?'hidden':'')+'><input type="checkbox" id="dictation-consent"><span><b>Use my microphone for dictation</b><small>Your browser’s speech provider may process the audio. Ayllo receives the text and does not record or store your audio. Avoid private contact details.</small></span></label><div class="request-assist-actions"><button type="button" class="button outline" id="dictate-request" '+(!supported?'disabled':'')+'>Dictate my request</button><button type="button" class="text-button" id="stop-dictation" hidden>Stop dictation</button></div><p class="request-assist-status" id="dictation-status" role="status">'+(supported?'Optional. Dictation starts only after you agree and press the button.':'Dictation is not available in this browser. Type your request, or use your device’s keyboard dictation if available.')+'</p></details>';
    description.closest('label').after(section);
    const status=$('#dictation-status'),start=$('#dictate-request'),stop=$('#stop-dictation'),preview=$('#review-listing');
    active=createDictation({Recognition,isCurrent:()=>form.isConnected&&composerMode==='request',onText:text=>{description.value=text;description.dispatchEvent(new Event('input',{bubbles:true}))},onStatus:text=>{if(form.isConnected)status.textContent=text},onState:listening=>{description.readOnly=listening;preview.disabled=listening;start.hidden=listening;stop.hidden=!listening}});
    start.onclick=()=>{if(!$('#dictation-consent').checked){status.textContent='Agree to browser dictation before starting, or type below.';$('#dictation-consent').focus();return}active.start(description.value)};
    stop.onclick=()=>active?.stop();
    const writer=document.createElement('div');writer.className='request-writer';
    writer.innerHTML='<button type="button" class="button outline" id="write-request" disabled>Help write my request</button><p class="request-writer-note" id="request-writer-note">'+(session?'Checking whether AI writing is connected…':'Sign in to use optional AI writing. You can write and preview a request now.')+'</p><p id="request-writer-status" role="status"></p>';
    section.after(writer);
    const button=$('#write-request'),note=$('#request-writer-note');
    if(session){try{const data=await api('matches');if(!form.isConnected)return;button.disabled=!data.aiSuggestionsAvailable;note.textContent=data.aiSuggestionsAvailable?'Optional: this button sends only your description to Ayllo’s AI provider to suggest a title and wording. Review the draft before publishing.':'AI writing is awaiting provider configuration. Your own words work just as well; edit below and preview your request.'}catch{if(form.isConnected)note.textContent='AI writing could not load. You can still type and publish your request.'}}
    button.onclick=async()=>{
      if(!form.isConnected)return;
      const original=description.value,title=form.elements.title.value;
      if(original.trim().length<5){$('#request-writer-status').textContent='First describe the item you need in a few words.';description.focus();return}
      button.disabled=true;$('#request-writer-status').textContent='Preparing an editable draft…';
      try{
        const data=await send('enrichment',{action:'request-draft',notes:original,consent:true});
        if(!form.isConnected)return;
        if(data.draft&&description.value===original&&form.elements.title.value===title){description.value=data.draft.description;if(!title.trim())form.elements.title.value=data.draft.title;$('#request-writer-status').textContent=data.message;description.focus()}
        else $('#request-writer-status').textContent=data.draft?'Your text changed while the draft was being prepared. It has been preserved; try again when ready.':data.message;
      }catch(error){if(form.isConnected)$('#request-writer-status').textContent=error.message}
      finally{if(form.isConnected)button.disabled=false}
    };
  }
  root.aylloRequestAssist={mount,cleanup,createDictation};
})(window);
