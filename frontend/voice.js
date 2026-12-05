
(function(){
 const labels={queued:'Match found · Waiting for a call slot',starting:'Preparing a call',calling:'Talking with the recipient',ringing:'Calling the recipient',accepted:'Recipient said yes · Reserved',transferring:'Connecting to the giver',pickup_pending:'Reserved · Pickup still needs confirmation',declined:'This match was declined',no_answer:'No answer · Temporary hold released',failed:'Call could not be completed',cancelled:'Introduction stopped',completed:'Handoff complete'};
 let cachedProfile=null;
 async function state(){const data=await api('voice/profile');cachedProfile=data;return data}
 const checked=x=>x?' checked':'';
 function ready(data,role){return !!data?.profile.verified&&!data.profile.paused&&!!data.profile[role==='giver'?'giverConsent':'recipientConsent']}
 function header(title,text){return '<div class="dialog-intro"><h2>'+title+'</h2><p>'+text+'</p></div>'}
 async function openSettings(){
  if(!session){show(header('A friendly voice, when it helps.','Phone introductions are optional. Sign in to set your private number and preferences.')+signInNotice()+'<button class="text-button voice-demo-link" id="preview-phone-demo">Try the simulated call flow</button>');$('#preview-phone-demo').onclick=()=>demo();return}
  show(header('Your phone introductions.','Loading your private call preferences…'));
  try{
   const data=await state(),p=data.profile,c=data.config;
   show(header('A friendly call. Your choice.','Ayllo can call about a matching item and, with a clear yes, connect you to its giver.')+
    '<div class="notice '+(c.enabled?'success':'')+'">'+esc(c.message)+'</div>'+
    (c.demoVerification?'<div class="notice trial-notice"><b>Demo mode</b><br>No text message is sent. Only the team’s two test numbers are accepted, and calls go only to them.</div>':'')+
    (c.trialMode&&!c.demoVerification?'<div class="notice trial-notice"><b>Twilio trial verification</b><br>Only team-approved numbers that are verified in the Twilio account can receive codes. Texts use Twilio’s test template. Codes do not enable automated calls.</div>':'')+
    '<form id="phone-preferences"><label class="field">Your first name<input name="firstName" required maxlength="50" autocomplete="given-name" value="'+esc(p.firstName)+'" placeholder="How should Ayllo greet you?"></label>'+
    '<div class="phone-verification-status">'+(p.verified?icon('check')+'<div><b>Verified number</b><span>'+esc(p.phoneMasked)+'</span></div>':icon('phone')+'<div><b>No verified phone number yet</b><span>Your number never appears on public listings.</span></div>')+'</div>'+
    '<label class="check-field"><input type="checkbox" name="recipientConsent"'+checked(p.recipientConsent)+'><span><b>Call me when something matches my need</b><small>Only for needs where I enable phone introductions.</small></span></label>'+
    '<label class="check-field"><input type="checkbox" name="giverConsent"'+checked(p.giverConsent)+'><span><b>Let interested neighbors connect with me</b><small>Only for items where I explicitly allow automatic introductions.</small></span></label>'+
    '<label class="check-field"><input type="checkbox" name="paused"'+checked(p.paused)+'><span><b>Pause all automated calls</b><small>You can pause at any time without deleting your listings.</small></span></label>'+
    '<p id="phone-preference-error" class="form-error" role="alert" hidden></p><button class="button primary wide">Save call preferences</button></form>'+
    '<section class="phone-number-section"><h3>'+(p.verified?'Change your number':'Verify your number')+'</h3><p>A verification text confirms this number belongs to you. No match calls start during verification.</p>'+
    '<form id="phone-verification"><label class="field">Phone number with country code<input name="phone" type="tel" autocomplete="tel" placeholder="+1 212 555 0123" required maxlength="25"></label>'+
    '<label class="check-field"><input type="checkbox" name="verificationConsent" required><span>'+(c.demoVerification?'This is one of the team’s test numbers, and I agree to receive test calls on it.':'Send me one verification text at this number.')+'</span></label>'+
    '<p id="phone-verification-error" class="form-error" role="alert" hidden></p>'+
    '<button class="button outline wide"'+(c.verificationReady?'':' disabled')+'>'+(c.demoVerification?'Use this test number':'Send verification code')+'</button>'+
    (!c.verificationReady?'<p class="small-note">Verification is not connected yet. No text messages or calls will be sent.</p>':'')+'</form>'+
    (p.hasPending?'<form id="phone-code-form"><label class="field">Code sent to '+esc(p.pendingMasked)+'<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{4,10}" maxlength="10" required placeholder="Verification code"></label><p id="phone-code-error" class="form-error" role="alert" hidden></p><button class="button primary wide">Verify my number</button></form>':'')+
    '</section><div class="phone-footer-actions"><button class="text-button" id="phone-history-button">My introductions</button><button class="text-button" id="preview-phone-demo">Try a simulated call</button>'+(p.verified||p.hasPending?'<button class="text-button" id="remove-phone">Remove my number</button>':'')+'</div>');
   $('#phone-preferences').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('button');b.disabled=true;try{await send('voice/profile',{firstName:f.get('firstName'),recipientConsent:f.has('recipientConsent'),giverConsent:f.has('giverConsent'),paused:f.has('paused')},'PATCH');toast('Your private call preferences are saved.');await openSettings()}catch(error){$('#phone-preference-error').hidden=false;$('#phone-preference-error').textContent=error.message;b.disabled=false}};
   $('#phone-verification').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('button');b.disabled=true;try{const result=await send('voice/verification',{firstName:$('#phone-preferences [name=firstName]').value,phone:f.get('phone'),verificationConsent:f.has('verificationConsent')});await openSettings();toast(result.verified?'Test number confirmed. Choose your preferences and unpause when ready.':'Check your text messages for the verification code.')}catch(error){$('#phone-verification-error').hidden=false;$('#phone-verification-error').textContent=error.message;b.disabled=false}};
   $('#phone-code-form')?.addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await send('voice/verification-check',{code:new FormData(e.target).get('code')});await openSettings();toast('Number verified. Choose your preferences and unpause when ready.')}catch(error){$('#phone-code-error').hidden=false;$('#phone-code-error').textContent=error.message;b.disabled=false}});
   $('#phone-history-button').onclick=openHistory;$('#preview-phone-demo').onclick=()=>demo();$('#remove-phone')?.addEventListener('click',()=>{show(header('Remove your phone number?','This pauses calls and removes your stored phone number. Your listings and reservations stay in My corner.')+'<div class="form-actions"><button class="button outline" id="keep-phone">Keep it</button><button class="button primary" id="confirm-remove-phone">Remove my number</button></div>');$('#keep-phone').onclick=openSettings;$('#confirm-remove-phone').onclick=async()=>{try{await send('voice/remove-number',{});toast('Phone number removed. Calls are paused.');await openSettings()}catch(error){toast(error.message)}}});
  }catch(error){show(header('Phone settings could not open.',esc(error.message)))}
 }
 async function openHistory(){
  if(!session){openSettings();return}
  show(header('Your introductions.','Loading call progress…'));
  try{
   const data=await api('voice/jobs');
   show(header('A little closer to meeting.','A phone introduction reserves an item only after a clear yes. A completed call never automatically marks an item given.')+
    '<div class="notice">'+esc(data.config.message)+'</div>'+
    (data.jobs.length?data.jobs.map(j=>'<article class="call-history-item"><span class="call-history-icon">'+icon('phone')+'</span><div><h3>'+esc(j.title)+'</h3><b>'+esc(labels[j.status]||'Check your introduction')+'</b><p>For: '+esc(j.needTitle)+' · '+esc(j.role==='giver'?'Your item':'Your need')+'</p><small>'+esc(j.matchReason)+'</small>'+
     (j.status==='pickup_pending'?'<p class="small-note">A transfer request is not proof that the giver answered. Use My corner to save a pickup plan or release the reservation.</p>':'')+
     (['failed','no_answer'].includes(j.status)&&j.attempts<2&&j.outcome!=='provider_result_unknown'&&data.config.enabled?'<button class="text-button" data-retry-call="'+esc(j.id)+'">Request one retry</button>':'')+'</div></article>').join(''):'<div class="corner-empty"><p>No phone introductions yet. Verify your number, choose call preferences, and enable calls on an item or need.</p></div>')+
    '<div class="phone-footer-actions"><button class="text-button" id="refresh-call-history">Refresh progress</button><button class="text-button" id="history-settings">Phone settings</button><button class="text-button" id="history-corner">My corner</button><button class="text-button" id="preview-phone-demo">Try a simulated call</button></div>');
   $('#refresh-call-history').onclick=openHistory;$('#history-settings').onclick=openSettings;$('#history-corner').onclick=()=>openCorner();$('#preview-phone-demo').onclick=()=>demo();document.querySelectorAll('[data-retry-call]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await send('voice/retry',{jobId:b.dataset.retryCall});await openHistory();toast('Retry requested. Cooldowns and consent still apply.')}catch(error){toast(error.message);b.disabled=false}});
  }catch(error){show(header('Introductions could not load.',esc(error.message)))}
 }
 function demo(step='intro'){
  const start=step==='intro',yes=step==='yes';
  show('<div class="demo-pill">SIMULATION · NO PHONE CALLS</div>'+header(start?'A familiar voice. A useful match.':yes?'A clear yes. One guarded introduction.':'A polite no. Another chance to help.',
   start?'This example uses Maya and a grey chair. It does not use real phone numbers or change any listing.':yes?'The real service would recheck the item and need, reserve them together, and ask the provider to connect to the giver.':'The real service would release the temporary hold, leave Maya’s need open, and try the next eligible neighbor.')+
   '<div class="call-demo-card"><span>'+icon('phone')+'</span><b>Ayllo assistant</b><p>'+esc(start?'Hi Maya, I’m Ayllo’s automated assistant. You asked for a study chair. A nearby neighbor has a grey chair available. Would you like me to connect you with the giver?':yes?'Thanks, Maya. One moment while I check that it’s still available.':'No problem, Maya. Your need stays open for another item. Have a good day.')+'</p></div>'+
   (start?'<div class="form-actions"><button class="button outline" id="demo-no">No, thank you</button><button class="button primary" id="demo-yes">Yes, connect me</button></div>':'<div class="notice success">'+(yes?'Example outcome: reserved → transfer requested → pickup confirmation pending.':'Example outcome: this match declined → next suitable recipient. No item is marked given.')+'</div><button class="button outline wide" id="demo-again">Try the example again</button>')+
   '<button class="text-button voice-demo-link" id="demo-settings">Open phone settings</button>');
  $('#demo-yes')?.addEventListener('click',()=>demo('yes'));$('#demo-no')?.addEventListener('click',()=>demo('no'));$('#demo-again')?.addEventListener('click',()=>demo());$('#demo-settings').onclick=openSettings;
 }
 async function enhanceComposer(mode,d){
  const form=$('#listing-form');if(!form)return;
  form.querySelector('.voice-choice')?.remove();
  let data=null;if(session)try{data=await state()}catch{}
  if(form!==$('#listing-form'))return;
  const role=mode==='request'?'recipient':'giver',ok=mode!=='time'&&ready(data,role);
  const block=document.createElement('div');block.className='voice-choice';
  block.innerHTML='<label class="check-field"><input type="checkbox" name="callOptIn"'+checked(ok&&(d.callOptIn===true||d.callOptIn==='on'))+(ok?'':' disabled')+'><span><b>'+(mode==='request'?'Call me about a suitable match':'Allow automatic phone introductions for this item')+'</b><small>'+(mode==='request'?'Ayllo may call your verified number about a matching item. You decide whether to connect.':'If a matching recipient says yes, Ayllo may reserve this item for them and connect the call to your verified number.')+'</small></span></label><button type="button" class="text-button" id="composer-phone-settings">'+(ok?'Review private phone settings':'Verify a number and choose call preferences')+'</button>'+(data&&!data.config.enabled?'<p class="small-note">The phone service is not connected yet. Posting an item will not place a call.</p>':'');
  $('#form-error').before(block);
  $('#composer-phone-settings').onclick=async()=>{formValues();try{await draftStore(draft)}catch{}await openSettings()};
 }
 async function enhanceRequest(enabled=false){
  const form=$('#request-form');if(!form)return;form.querySelector('.voice-choice')?.remove();
  let data=null;try{data=await state()}catch{}if(form!==$('#request-form')||!$('#request-need'))return;
  const ok=ready(data,'recipient'),block=document.createElement('div');block.className='voice-choice';
  block.innerHTML='<label class="check-field"><input name="callOptIn" type="checkbox"'+checked(ok&&enabled)+(ok?'':' disabled')+'><span><b>Call me about matches for this need</b><small>Only one matching item can be reserved for this need. You can pause calls in Phone settings.</small></span></label>'+(!ok?'<p class="small-note">Verify a number and enable recipient calls in Phone settings to use this option.</p>':'');
  $('#request-error').before(block);
 }
 function enhanceCorner(){}
 async function enhanceManage(item){
  const anchor=$('#back-corner');if(!anchor)return;
  const section=document.createElement('div');section.className='voice-choice manage-phone-choice';
  section.innerHTML='<b>Phone introductions</b><p class="small-note">'+(item.callOptIn?'Enabled for this listing. Your private call preferences still apply.':'Off for this listing. You remain in control of manual requests.')+'</p><button class="button outline" id="toggle-item-calls">'+(item.callOptIn?'Turn off introductions':'Allow phone introductions')+'</button><button class="text-button" id="manage-phone-settings">Phone settings</button>';
  anchor.before(section);$('#manage-phone-settings').onclick=openSettings;
  $('#toggle-item-calls').onclick=async e=>{e.target.disabled=true;try{await send('listings/'+item.id,{action:'phone-introductions',enabled:!item.callOptIn},'PATCH');toast(item.callOptIn?'Phone introductions turned off.':'Phone introductions enabled for this item.');await openCorner()}catch(error){toast(error.message);e.target.disabled=false}};
 }
 function bindNeedSettings(needs){
 document.querySelectorAll('[data-need-phone]').forEach(button=>button.onclick=async()=>{
  const need=needs.find(n=>n.id===button.dataset.needPhone);if(!need)return;
  let data;try{data=await state()}catch(error){toast(error.message);return}
  const ok=ready(data,'recipient');
  show(header('A call when the right thing comes along.',esc(need.title))+
   '<form id="need-phone-form"><label class="field">Neighborhood<input name="area" maxlength="60" required value="'+esc(need.area)+'" placeholder="e.g. Maplewood"></label><label class="field">What would make a good match?<textarea name="description" maxlength="1500" required>'+esc(need.description||need.title)+'</textarea></label>'+
   '<label class="check-field"><input name="enabled" type="checkbox"'+checked(ok&&need.callOptIn)+(ok?'':' disabled')+'><span><b>Call me about suitable matches for this need</b><small>A clear yes is still required before an item can be reserved.</small></span></label>'+
   (!ok?'<div class="notice">Verify your number and enable recipient calls in Phone settings first.</div>':'')+
   '<p id="need-phone-error" class="form-error" role="alert" hidden></p><button class="button primary wide">Save matching preferences</button></form><button class="text-button voice-demo-link" id="need-phone-settings">Phone settings</button>');
  $('#need-phone-settings').onclick=openSettings;
  $('#need-phone-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button'),f=new FormData(e.target);b.disabled=true;try{await send('needs/'+need.id,{action:'phone-introductions',enabled:f.has('enabled'),area:f.get('area'),description:f.get('description')},'PATCH');toast('Need matching preferences saved.');await openCorner('needs')}catch(error){$('#need-phone-error').hidden=false;$('#need-phone-error').textContent=error.message;b.disabled=false}};
 });
}
window.aylloVoice={bindNeedSettings,openSettings,openHistory,demo,enhanceComposer,enhanceRequest,enhanceCorner,enhanceManage};
 $('#phone-settings')?.addEventListener('click',openSettings);
 $('#phone-demo')?.addEventListener('click',()=>demo());
})();
