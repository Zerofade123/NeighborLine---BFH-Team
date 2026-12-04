/* Ayllo's need-first inbox and trust controls. No provider keys live in the browser. */
(() => {
  let inbox = [], aiAvailable = false, loadingBadge = false;
  const blank = {objectType:'',size:'',color:'',material:'',condition:''};
  const typeNames = ['chair','sofa','desk','table','bed','shelf','dresser','lamp','rug','mirror','cabinet','cookware','dishes','vacuum','fan'];
  function fields(value = {}) {
    return '<details class="matching-details"><summary>Matching details <span>Optional, but helpful</span></summary><p>Tell us what matters. Leave anything unknown blank. A match is a suggestion, not a guarantee.</p><div class="form-grid"><label class="field">Item type<select name="match_objectType"><option value="">Use my description</option>'+typeNames.map(t=>'<option value="'+t+'" '+(value.objectType===t?'selected':'')+'>'+t[0].toUpperCase()+t.slice(1)+'</option>').join('')+'</select></label>'+['size','color','material','condition'].map(k=>'<label class="field">'+k[0].toUpperCase()+k.slice(1)+'<input name="match_'+k+'" maxlength="40" pattern="[a-zA-Z0-9 -]*" value="'+esc(value[k]||'')+'" placeholder="'+({size:'small, medium, or large',color:'e.g. grey',material:'e.g. wood, if known',condition:'e.g. good'}[k])+'"></label>').join('')+'</div><small>Use “small” or “large” for size matching. Put exact dimensions in the description.</small></details>';
  }
  function values(form) {
    return Object.fromEntries(Object.keys(blank).map(k=>[k,form.elements['match_'+k]?.value.trim()||'']));
  }
  async function refreshBadge() {
    if(!session||loadingBadge)return;
    loadingBadge=true;
    try {
      const data=await api('matches'); inbox=data.matches; aiAvailable=data.aiSuggestionsAvailable;
      $('#match-count').textContent=data.unread;
      $('#match-count').hidden=!data.unread;
      $('#matches-button').setAttribute('aria-label','My matches'+(data.unread?', '+data.unread+' unread':''));
    } catch { /* Keep the last known count if a refresh fails. */ }
    finally { loadingBadge=false; }
  }
  async function openMatches() {
    if(!session){show('<div class="dialog-intro"><span class="eyebrow">A LITTLE LESS SEARCHING</span><h2>Ask once. Find your next home comfort.</h2><p>Post a need and we’ll keep matching items here for you. No phone number needed.</p></div>'+signInNotice());return}
    show('<div class="dialog-intro"><h2>Your matches.</h2><p>Looking for useful things nearby…</p></div>');
    try {
      const data=await api('matches');inbox=data.matches;aiAvailable=data.aiSuggestionsAvailable;
      let html='<div class="dialog-intro"><span class="eyebrow">FOUND WITH YOUR NEED IN MIND</span><h2>A little closer to what you need.</h2><p>Your matches stay here between visits. An alert does not reserve an item; the giver chooses a recipient.</p></div><div class="inbox-toolbar"><button class="button outline" data-compose="request">Post a need</button><button class="text-button" id="refresh-matches">Check again</button><button class="text-button" id="edit-needs">My needs</button></div>';
      if(!inbox.length)html+='<div class="inbox-empty"><span>'+icon('furniture')+'</span><h3>Something good may be on its way.</h3><p>Post the item you need, add your neighborhood and useful details, then check this inbox. New matches appear here when a giver posts.</p><small>In-app alerts only. No texts or calls are sent.</small></div>';
      else html+='<div class="match-list">'+inbox.map(m=>'<article class="match-card">'+(m.item.photos[0]?'<img src="'+esc(m.item.photos[0])+'" alt="'+esc(m.item.title)+'">':'')+'<div class="match-content"><div class="match-label">'+esc(m.label)+(m.read?'':'<span class="unread-tag">New</span>')+'</div><h3>'+esc(m.item.title)+'</h3><p class="match-for">For your need: '+esc(m.needTitle)+'</p><p class="match-reason">'+esc(m.reason)+'</p><p class="match-by">Shared by '+esc(m.item.name)+' · '+esc(m.item.area)+'</p><div class="match-actions"><button class="button primary" data-match="'+esc(m.id)+'">See this item</button><button class="text-button" data-dismiss-match="'+esc(m.id)+'">Not for me</button></div></div></article>').join('')+'</div><p class="card-summary">Match labels describe relevance, not a probability or a safety check. Availability is checked again before a request or reservation.</p>';
      show(html,'YOUR MATCH INBOX');
      $('#refresh-matches').onclick=async()=>{const b=$('#refresh-matches');b.disabled=true;try{await send('matches',{action:'refresh'});await openMatches();await refreshBadge()}catch(error){toast(error.message);b.disabled=false}};
      $('#edit-needs').onclick=()=>openCorner('needs');
      document.querySelectorAll('[data-match]').forEach(b=>b.onclick=async()=>{const match=inbox.find(m=>m.id===b.dataset.match);try{await send('matches/'+match.id,{action:'read'},'PATCH');await refresh();const item=listings.find(i=>i.id===match.item.id);if(!item){toast('That item is no longer available. Your inbox has been refreshed.');await openMatches();return}openDetail({...item,matchingNeedId:match.needId});await refreshBadge()}catch(error){toast(error.message)}});
      document.querySelectorAll('[data-dismiss-match]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await send('matches/'+b.dataset.dismissMatch,{action:'dismiss'},'PATCH');await openMatches();await refreshBadge()}catch(error){toast(error.message);b.disabled=false}});
      await refreshBadge();
    }catch(error){show('<div class="dialog-intro"><h2>Your matches couldn’t load.</h2><p>'+esc(error.message)+'</p></div><button class="button outline" id="retry-inbox">Try again</button>');$('#retry-inbox').onclick=openMatches}
  }
  function enhanceComposer(mode,draft) {
    const form=$('#listing-form');if(!form)return;
    const section=document.createElement('section');section.className='matching-section';
    section.innerHTML=fields(draft.attributes||{})+(mode==='request'?'':'<div class="ai-suggestion"><button type="button" class="text-button" id="ai-details" '+(!aiAvailable?'disabled':'')+'>Suggest details with AI</button><small>'+(aiAvailable?'Optional: sends your title, description and cover photo to OpenAI. Check and edit the suggestions before publishing.':'Photo AI is awaiting provider configuration. Your description and the details above already support matching.')+'</small><p id="ai-result" role="status"></p></div>');
    form.querySelector('.form-actions').before(section);
    if($('#ai-details'))$('#ai-details').onclick=async()=>{
      const b=$('#ai-details');b.disabled=true;$('#ai-result').textContent='Looking at the item details…';
      try{const data=await send('enrichment',{title:form.elements.title.value,description:form.elements.description.value,photo:draftPhotos[0],consent:true});$('#ai-result').textContent=data.message;if(data.attributes){for(const k of Object.keys(blank))form.elements['match_'+k].value=data.attributes[k];form.querySelector('.matching-details').open=true}}
      catch(error){$('#ai-result').textContent=error.message}finally{b.disabled=false}
    };
  }
  function safetyButtons(type,id){return '<div class="safety-actions"><button class="text-button" data-report-type="'+type+'" data-report-id="'+esc(id)+'">Report</button><button class="text-button" data-block-type="'+type+'" data-block-id="'+esc(id)+'">Block this user</button></div>'}
  function bindSafety() {
    document.querySelectorAll('[data-report-id]').forEach(b=>b.onclick=()=>report(b.dataset.reportType,b.dataset.reportId));
    document.querySelectorAll('[data-block-id]').forEach(b=>b.onclick=()=>block(b.dataset.blockType,b.dataset.blockId));
  }
  function report(type,id){
    if(!session){show(signInNotice());return}
    show('<div class="dialog-intro"><h2>Help keep this space neighborly.</h2><p>Reports are saved for the hackathon team. This prototype has no staffed moderation service. For an immediate threat, seek local emergency help.</p></div><form id="report-form"><label class="field">What is the issue?<select name="reason"><option value="unsafe_item">Unsafe item</option><option value="misleading">Misleading listing</option><option value="harassment">Harassment</option><option value="spam">Spam</option><option value="other">Something else</option></select></label><label class="field">A little context<textarea name="details" maxlength="600" placeholder="Please avoid private contact details."></textarea></label><p class="form-error" id="safety-error" role="alert" hidden></p><button class="button primary">Save report</button></form>');
    $('#report-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const result=await send('safety',{action:'report',targetType:type,targetId:id,...Object.fromEntries(new FormData(e.target))});show('<div class="dialog-intro"><h2>Thank you for speaking up.</h2><p>'+esc(result.message)+'</p></div><button class="button outline" id="after-report">Back to the neighborhood</button>');$('#after-report').onclick=()=>modal.close()}catch(error){$('#safety-error').hidden=false;$('#safety-error').textContent=error.message;b.disabled=false}};
  }
  function block(type,id){
    if(!session){show(signInNotice());return}
    show('<div class="dialog-intro"><h2>Make a little space.</h2><p>Blocking hides your listings and matches from each other while signed in, and prevents new requests and approvals between you. Any reservation between you will be released and its private pickup plan cleared.</p><p>Public listings can still be viewed anonymously. You can undo the block in My corner.</p></div><div class="form-actions"><button class="button outline" id="cancel-block">Go back</button><button class="button primary" id="confirm-block">Block user</button></div><p class="form-error" id="safety-error" role="alert" hidden></p>');
    $('#cancel-block').onclick=()=>openCorner();$('#confirm-block').onclick=async()=>{const b=$('#confirm-block');b.disabled=true;try{await send('safety',{action:'block',targetType:type,targetId:id});await refresh();await refreshBadge();modal.close();toast('User blocked. Requests and approvals between you are stopped.')}catch(error){$('#safety-error').hidden=false;$('#safety-error').textContent=error.message;b.disabled=false}};
  }
  async function openBlocks(){
    if(!session){show(signInNotice());return}
    try{const data=await api('safety');show('<div class="dialog-intro"><h2>Your boundaries.</h2><p>Unblocking allows future interactions. It does not restore withdrawn requests or pickup plans.</p></div>'+(data.blocks.length?data.blocks.map(b=>'<div class="corner-item"><h3>'+esc(b.label)+'</h3><button class="button outline" data-unblock="'+esc(b.id)+'">Unblock</button></div>').join(''):'<div class="inbox-empty"><p>You have not blocked anyone.</p></div>'));document.querySelectorAll('[data-unblock]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await send('safety/'+b.dataset.unblock,{},'PATCH');await refresh();await openBlocks()}catch(error){toast(error.message);b.disabled=false}})}catch(error){toast(error.message)}
  }
  function enhanceDetail(item){if(item.sample||item.mine)return;content.insertAdjacentHTML('beforeend',safetyButtons('listing',item.id));bindSafety()}
  function enhanceCorner(data){
    content.insertAdjacentHTML('beforeend','<div class="corner-tools"><button class="text-button" id="corner-matches">My matches</button><button class="text-button" id="corner-blocks">Blocked users</button></div>');
    $('#corner-matches').onclick=openMatches;$('#corner-blocks').onclick=openBlocks;
    document.querySelectorAll('[data-edit-need]').forEach(b=>b.onclick=()=>editNeed(data.needs.find(n=>n.id===b.dataset.editNeed)));
    bindSafety();
  }
  function editNeed(need){
    show('<div class="dialog-intro"><h2>A better picture of what you need.</h2><p>'+esc(need.title)+'</p></div><form id="need-details-form"><label class="field">Neighborhood<input name="area" required maxlength="60" value="'+esc(need.area)+'"><small>Use the same neighborhood name as nearby listings. No street address.</small></label><label class="field">Useful details<textarea name="description" required maxlength="1500">'+esc(need.description||need.title)+'</textarea></label>'+fields(need.attributes)+'<p class="form-error" id="need-details-error" role="alert" hidden></p><button class="button primary">Save and check matches</button></form>');
    $('#need-details-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await send('needs/'+need.id,{action:'details',area:e.target.elements.area.value,description:e.target.elements.description.value,attributes:values(e.target)},'PATCH');await openMatches();await refreshBadge()}catch(error){$('#need-details-error').hidden=false;$('#need-details-error').textContent=error.message;b.disabled=false}};
  }
  $('#matches-button').onclick=openMatches;$('#mobile-matches').onclick=openMatches;
  window.aylloCommunity={aiReady:()=>aiAvailable,refreshBadge,openMatches,enhanceComposer,enhanceDetail,enhanceCorner,bindSafety,safetyButtons,values};
})();
