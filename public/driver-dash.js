(() => {
  'use strict';
  function boot() {
  const home = document.getElementById('customer-home');
  if (!home) return false;
  if (document.getElementById('driver-dash-launch')) return true;

  const launch = document.createElement('button');
  launch.type = 'button';
  launch.id = 'driver-dash-launch';
  launch.className = 'driver-dash-launch';
  // Keep the game discoverable after refreshes; availability only changes the hint copy.
  launch.hidden = false;
  launch.innerHTML = '<span class="driver-dash-launch-icon" aria-hidden="true">🚚</span><span><strong>Play SwiftHaul Driver Dash</strong><small>Take a quick delivery run while you wait</small></span><span aria-hidden="true">→</span>';
  const intro = home.querySelector('.customer-home-intro');
  (intro || home).append(launch);

  const overlay = document.createElement('section');
  overlay.className = 'driver-dash-overlay';
  overlay.id = 'driver-dash-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-labelledby','driver-dash-title');
  overlay.innerHTML = `
    <div class="driver-dash-panel">
      <header class="driver-dash-header">
        <div><p class="driver-dash-kicker">SWIFTHAUL MINI GAME</p><h2 id="driver-dash-title">Driver Dash</h2></div>
        <div class="driver-dash-header-actions"><button type="button" class="driver-dash-sound" data-dash-sound aria-pressed="false">Sound: Off</button><button type="button" class="driver-dash-close" aria-label="Close game">×</button></div>
      </header>
      <details class="driver-dash-drawer"><summary>Points &amp; rewards <span>View balance and rules</span></summary><div class="driver-dash-drawer-content">
        <section class="driver-dash-rewards" data-dash-rewards hidden><div class="driver-dash-rewards-top"><strong>Dash Rewards</strong><span class="driver-dash-cashout-goal">25,000 pts = R150</span></div><p data-reward-progress>Sign in to earn reward points.</p><div class="driver-dash-reward-track"><span data-reward-fill></span></div><small data-reward-best>Account best score: —</small><p data-reward-history class="driver-dash-reward-history">Your reward milestones will appear here.</p><div data-reward-wallet style="display:grid;gap:8px;margin-top:12px"></div></section>
        <details class="driver-dash-how"><summary>Rewards rules and conditions <span>Read more</span></summary><div class="driver-dash-how-content"><p><strong>Play and earn:</strong> Each 30-second run can earn reward points when you are signed in. Guest and offline games are for fun only. Every submitted round is checked by SwiftHaul Admin before points are credited.</p><p><strong>Voucher stages:</strong> Reach 1,000 points for R10, 2,500 points for R20, or 5,000 points for R40. You can choose to claim a stage when it becomes available. A voucher is only usable after Admin approval and reduces a delivery quote of R200 or more. SwiftHaul absorbs the discount; driver earnings are not reduced.</p><p><strong>Save towards R150:</strong> Instead of claiming voucher stages, you can keep your unused points and work towards 25,000 unused points. At 25,000, you may choose to keep your points or request the optional R150 cash-out. The request is reviewed by Admin.</p><p><strong>Cash-out conditions:</strong> If Admin rejects the cash-out, your points remain intact. While a cash-out is pending, reward earning and voucher actions are paused. After Admin confirms the R150 payment, all remaining unused points and unredeemed milestone rewards are forfeited. Reaching 25,000 points does not automatically submit a request.</p><p><strong>Fair play:</strong> Game rewards never change delivery prices, driver matching or driver earnings. Admin verification applies to every game round and reward claim.</p></div></details>
      </div></details>
      <div class="driver-dash-stats"><span>Score <strong data-dash-score>0</strong></span><span>Time <strong data-dash-time>30</strong>s</span><span>Best <strong data-dash-best>0</strong></span></div>
      <section class="driver-dash-notice" data-dash-notice hidden role="alertdialog" aria-live="assertive" aria-labelledby="dash-notice-title">
        <div class="driver-dash-notice-top"><span>SWIFTHAUL UPDATE</span><button type="button" data-dash-notice-x aria-label="Save for later">×</button></div>
        <h3 id="dash-notice-title" data-dash-notice-title>New update</h3>
        <p data-dash-notice-body></p>
        <div class="driver-dash-notice-actions"><button type="button" data-dash-notice-open>Open</button><button type="button" data-dash-notice-minimise>Minimise</button><button type="button" data-dash-notice-later>Later</button></div>
      </section>
      <button type="button" class="driver-dash-saved-updates" data-dash-saved hidden>Saved updates <span data-dash-saved-count>0</span></button>
      <canvas class="driver-dash-canvas" width="360" height="480" aria-label="Delivery van game. Use the left and right controls to collect parcels and avoid traffic obstacles."></canvas>
      <p class="driver-dash-message" role="status" aria-live="polite">Tap Start, then steer left and right to collect parcels.</p>
      <div class="driver-dash-controls"><button type="button" data-dash-left aria-label="Steer left">←</button><button type="button" data-dash-start>Start game</button><button type="button" data-dash-right aria-label="Steer right">→</button></div>
      <p class="driver-dash-footnote">Game rewards never affect delivery prices or driver earnings.</p>
    </div>`;
  document.body.append(overlay);
  const canvas=overlay.querySelector('canvas'), ctx=canvas.getContext('2d');
  const scoreEl=overlay.querySelector('[data-dash-score]'), timeEl=overlay.querySelector('[data-dash-time]'), bestEl=overlay.querySelector('[data-dash-best]');
  const startBtn=overlay.querySelector('[data-dash-start]'), message=overlay.querySelector('.driver-dash-message');
  const soundBtn=overlay.querySelector('[data-dash-sound]');
  const notice=overlay.querySelector('[data-dash-notice]'), noticeTitle=overlay.querySelector('[data-dash-notice-title]'), noticeBody=overlay.querySelector('[data-dash-notice-body]');
  const savedButton=overlay.querySelector('[data-dash-saved]'), savedCount=overlay.querySelector('[data-dash-saved-count]');
  let activeNotice=null, gamePaused=false, audioContext=null, soundEnabled=false;
  try{soundEnabled=localStorage.getItem('swifthaul-driver-dash-sound')==='on'}catch{}
  function updateSoundButton(){soundBtn.textContent=soundEnabled?'Sound: On':'Sound: Off';soundBtn.setAttribute('aria-pressed',String(soundEnabled));}
  function playSound(kind){
    if(!soundEnabled)return;
    const AudioCtor=window.AudioContext||window.webkitAudioContext;if(!AudioCtor)return;
    try{
      audioContext=audioContext||new AudioCtor();
      if(audioContext.state==='suspended')void audioContext.resume();
      const patterns={
        pickup:[[660,0.07],[880,0.11]],
        obstacle:[[190,0.16],[130,0.12]],
        start:[[392,0.08],[523,0.12]],
        level:[[523,0.08],[659,0.08],[784,0.16]],
        over:[[440,0.10],[330,0.12],[220,0.18]]
      };
      let offset=0;
      for(const [frequency,duration] of (patterns[kind]||patterns.pickup)){
        const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),at=audioContext.currentTime+offset;
        oscillator.type=kind==='obstacle'?'square':'sine';
        oscillator.frequency.setValueAtTime(frequency,at);
        gain.gain.setValueAtTime(0.0001,at);
        gain.gain.exponentialRampToValueAtTime(kind==='obstacle'?0.045:0.055,at+0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001,at+duration);
        oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(at);oscillator.stop(at+duration+0.02);
        offset+=duration*0.78;
      }
    }catch{}
  }
  updateSoundButton();
  soundBtn.addEventListener('click',()=>{
    soundEnabled=!soundEnabled;
    try{localStorage.setItem('swifthaul-driver-dash-sound',soundEnabled?'on':'off')}catch{}
    updateSoundButton();if(soundEnabled)playSound('pickup');
  });
  const savedKey='swifthaul-driver-dash-saved-updates';
  function readSaved(){try{return JSON.parse(localStorage.getItem(savedKey)||'[]').filter(x=>x&&x.title);}catch{return [];}}
  function writeSaved(items){try{localStorage.setItem(savedKey,JSON.stringify(items.slice(-20)));}catch{}updateSavedButton();}
  function updateSavedButton(){const n=readSaved().length;savedButton.hidden=!n;savedCount.textContent=String(n);}
  function pauseGame(){if(!running||gamePaused)return;gamePaused=true;cancelAnimationFrame(raf);draw();}
  function resumeGame(){if(!running||!gamePaused)return;gamePaused=false;lastTime=0;raf=requestAnimationFrame(tick);}
  function saveNotice(item){const list=readSaved();list.push({...item,savedAt:new Date().toISOString()});writeSaved(list);}
  function dismissNotice(mode){if(!activeNotice)return;const item=activeNotice;activeNotice=null;notice.hidden=true;if(mode==='later'&&!item.saved)saveNotice(item);if(mode==='open'&&item.saved){const list=readSaved();const index=list.findIndex(x=>x.savedAt===item.savedAt);if(index>=0){list.splice(index,1);writeSaved(list);}}if(mode==='minimise'||mode==='later')resumeGame();}
  let bannerNotice=null;
  function openNotice(item){
    if(!item)return;
    if(item.waybill){window.dispatchEvent(new CustomEvent('swifthaul:open-booking',{detail:{waybill:String(item.waybill)}}));return;}
    const target=String(item.url||'');
    if(target.startsWith('http'))window.location.assign(target);
    else if(target.startsWith('#')){const node=document.querySelector(target);if(node)node.scrollIntoView({behavior:'smooth',block:'start'});}
  }
  const alertBanner=document.getElementById('customer-alert-banner');
  const alertLabel=alertBanner?.querySelector('[data-customer-alert-text]');
  if(alertLabel){alertLabel.style.cursor='pointer';alertLabel.setAttribute('role','button');alertLabel.setAttribute('tabindex','0');alertLabel.addEventListener('click',()=>openNotice(bannerNotice));alertLabel.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openNotice(bannerNotice);}});}
  function showNotice(item){if(!item||!item.title)return;if(!overlay.hidden&&running){activeNotice={...item,title:String(item.title).slice(0,100),body:String(item.body||'').slice(0,240),url:item.url||'#ordersContainer',kind:item.kind||'update'};noticeTitle.textContent=activeNotice.title;noticeBody.textContent=activeNotice.body;notice.hidden=false;pauseGame();}else{const banner=document.getElementById('customer-alert-banner');const label=banner&&banner.querySelector('[data-customer-alert-text]');if(banner&&label){bannerNotice={...item};label.textContent=String(item.title)+(item.body?' · '+String(item.body):'');banner.hidden=false;}}}
  window.SwiftHaulDashNotify=showNotice;
  overlay.querySelector('[data-dash-notice-open]').addEventListener('click',()=>{const item=activeNotice;dismissNotice('open');close();openNotice(item);});
  overlay.querySelector('[data-dash-notice-minimise]').addEventListener('click',()=>dismissNotice('minimise'));
  overlay.querySelector('[data-dash-notice-later]').addEventListener('click',()=>dismissNotice('later'));
  overlay.querySelector('[data-dash-notice-x]').addEventListener('click',()=>dismissNotice('later'));
  savedButton.addEventListener('click',()=>{const list=readSaved();if(!list.length)return;const next=list[0];noticeTitle.textContent='Saved update';noticeBody.textContent=next.title+(next.body?' · '+next.body:'');notice.hidden=false;activeNotice={...next,saved:true,url:next.url||'#ordersContainer'};savedButton.hidden=true;pauseGame();});
  updateSavedButton();
  const rewardsPanel=overlay.querySelector('[data-dash-rewards]'), rewardProgress=overlay.querySelector('[data-reward-progress]'), rewardFill=overlay.querySelector('[data-reward-fill]'), rewardBest=overlay.querySelector('[data-reward-best]'), rewardHistory=overlay.querySelector('[data-reward-history]'), rewardWallet=overlay.querySelector('[data-reward-wallet]');
  let rewardRoundId=null, rewardEligible=false, rewardSubmitting=false, rewardSummary=null, lifetimeRewardPoints=0, hardMode=false;
  function signedInCustomer(){return document.body.dataset.authState==='authenticated'&&document.body.dataset.guestPreview!=='true'&&!!window.swiftHaulSupabase;}
  const REWARD_TERMS_VERSION='2026-11-28-v2';
  function confirmRewardTerms(action){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='driver-dash-terms-dialog';
      dialog.innerHTML='<form method="dialog" class="driver-dash-terms-card"><button type="button" class="driver-dash-terms-close" aria-label="Close">×</button><p class="driver-dash-kicker">SWIFTHAUL DASH REWARDS · TERMS v2</p><h2>Rewards and R150 cash-out terms</h2><div class="driver-dash-terms-copy"><h3>Voucher stages</h3><p>1,000 points = R10; 2,500 points = R20; 5,000 points = R40. You may choose to claim a milestone voucher. It is only usable after Admin approval and applies to a delivery quote of R200 or more. SwiftHaul absorbs the discount; it does not reduce driver earnings.</p><h3>Optional R150 cash-out</h3><p>Instead of claiming voucher stages, you may keep your unused points and work towards 25,000 unused points. At 25,000 unused points, you may choose to keep saving or request the optional R150 cash-out. Reaching the threshold does not automatically submit a request.</p><h3>Admin review and points</h3><p>Every game round is reviewed by Admin before points are credited. Voucher claims and cash-out requests are also reviewed. If a cash-out request is rejected, your points remain intact. While a cash-out is pending, reward earning and voucher actions are paused.</p><p><strong>After Admin confirms payment of the R150 cash-out, all remaining unused points and unredeemed milestone rewards are forfeited.</strong> Already redeemed vouchers remain subject to their stated use conditions.</p><h3>Game rules</h3><p>Only signed-in customers earn reward points; guest and offline play earns no points. Game rewards do not affect delivery prices, driver matching or driver earnings.</p></div><label class="driver-dash-terms-check"><input type="checkbox" required><span>I have read and agree to these Dash Rewards terms, including the optional R150 cash-out conditions.</span></label><div class="driver-dash-terms-actions"><button type="button" data-terms-cancel>Cancel</button><button type="submit" class="primary">Accept and continue</button></div></form>';
      const form=dialog.querySelector('form');
      const finish=value=>{try{dialog.close()}catch{}dialog.remove();resolve(value)};
      dialog.querySelector('.driver-dash-terms-close').addEventListener('click',()=>finish(false));
      dialog.querySelector('[data-terms-cancel]').addEventListener('click',()=>finish(false));
      form.addEventListener('submit',event=>{event.preventDefault();const checkbox=dialog.querySelector('input[type=checkbox]');if(!checkbox.checked)return;finish(true)});
      dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false)});
      document.body.append(dialog);
      if(typeof dialog.showModal==='function')dialog.showModal();else{dialog.setAttribute('open','');dialog.style.display='block';}
    });
  }
  async function refreshRewards(){
    rewardsPanel.hidden=false;
    if(!signedInCustomer()){rewardProgress.textContent='Sign in to earn reward points. Guest and offline games are for fun only.';rewardFill.style.width='0%';rewardBest.textContent='Account best score: sign in to view';rewardHistory.textContent='Sign in to see approved vouchers and milestone reviews.';rewardWallet.replaceChildren();return;}
    try{const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{method:'GET'});if(error)throw error;rewardSummary=data;const s=data.summary||{};lifetimeRewardPoints=Number(s.lifetime_points||0);const pts=Number(s.cycle_points||0);rewardProgress.textContent='Cycle '+(s.cycle_number||1)+': '+pts.toLocaleString()+' / 5,000 points · Lifetime '+Number(s.lifetime_points||0).toLocaleString();rewardFill.style.width=Math.min(100,pts/50)+'%';rewardBest.textContent='Account best score: '+Number(s.best_score||0).toLocaleString()+' · All-time personal best';const pending=(data.milestones||[]).filter(m=>m.status==='pending');if(pending.length)rewardProgress.textContent+=' · '+pending.length+' milestone(s) awaiting Admin verification';rewardHistory.textContent=(data.milestones||[]).slice(0,6).map(m=>m.milestone_points.toLocaleString()+' points: '+(m.claim_status==='pending'?'Voucher claim awaiting Admin approval':m.claim_status==='rejected'?'Voucher claim rejected · points retained':m.status==='approved'?'Milestone approved · voucher ready to claim':m.status==='pending'?'Awaiting Admin verification':m.status==='rejected'?'Not approved':m.status==='forfeited'?'Forfeited after cash-out':m.status==='redeemed'?'Voucher issued':'In progress')).join('  |  ')||'No reward milestones reached yet.';
      rewardWallet.replaceChildren();
      const balance=document.createElement('p');balance.textContent='Available points: '+Number(s.available_points||0).toLocaleString()+' · Points used: '+Number(s.points_spent||0).toLocaleString();rewardWallet.append(balance);
      const activeCashout=(data.cashouts||[]).some(c=>c.status==='pending');
      const latestRejectedCashout=(data.cashouts||[]).find(c=>c.status==='rejected');
      const cashoutPromptKey=String(s.cycle_number||1)+':'+String(latestRejectedCashout?.id||'none');
      let cashoutPromptDismissed=false;try{cashoutPromptDismissed=localStorage.getItem('swifthaul-dash-cashout-dismissed')===cashoutPromptKey;}catch{}
      if(Number(s.available_points||0)>=25000&&!activeCashout&&!cashoutPromptDismissed){
        const prompt=document.createElement('div');prompt.style.cssText='padding:12px;border:1px solid #8b929b;border-radius:12px;display:grid;gap:8px';
        const promptText=document.createElement('strong');promptText.textContent='You have reached 25,000 unused points. Choose to keep saving or request the optional R150 cash-out. Admin must review and confirm payment.';prompt.append(promptText);
        const keep=document.createElement('button');keep.type='button';keep.textContent='Keep my points';keep.addEventListener('click',()=>{try{localStorage.setItem('swifthaul-dash-cashout-dismissed',cashoutPromptKey);}catch{}prompt.remove();const n=document.createElement('small');n.textContent='Your points remain available. You can request a cash-out later.';rewardWallet.append(n)});prompt.append(keep);
        const cash=document.createElement('button');cash.type='button';cash.className='primary';cash.textContent='Request R150 cash-out';cash.addEventListener('click',async()=>{cash.disabled=true;try{const accepted=await confirmRewardTerms('cashout');if(!accepted){cash.disabled=false;return;}const {error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'request_cashout',terms_accepted:true,terms_version:REWARD_TERMS_VERSION}});if(error)throw error;await refreshRewards();}catch{cash.disabled=false;message.textContent='Cash-out request could not be submitted. Your points have not been deducted.';}});prompt.append(cash);rewardWallet.append(prompt);
      } else if(activeCashout){const pending=document.createElement('p');pending.textContent='R150 cash-out request submitted. Your points are held while Admin reviews it.';rewardWallet.append(pending);}
      (data.milestones||[]).filter(m=>m.status==='redeemed'&&!m.voucher_applied_booking_waybill&&m.voucher_code).forEach(m=>{
        const ready=document.createElement('div');ready.style.cssText='display:grid;gap:5px;padding:10px;border:1px solid #8b929b;border-radius:10px';
        const label=document.createElement('strong');label.textContent='Ready to use · R'+(Number(m.reward_cents||0)/100).toFixed(0)+' off a R200+ delivery';ready.append(label);
        const code=document.createElement('code');code.textContent=m.voucher_code;ready.append(code);
        const copy=document.createElement('button');copy.type='button';copy.textContent='Copy voucher code';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(m.voucher_code);copy.textContent='Copied';}catch{copy.textContent='Select and copy the code above';}});ready.append(copy);
        rewardWallet.append(ready);
      });
      (data.milestones||[]).filter(m=>m.voucher_applied_booking_waybill).forEach(m=>{const used=document.createElement('small');used.textContent='Voucher '+m.voucher_code+' applied to booking '+m.voucher_applied_booking_waybill;rewardWallet.append(used)});
      (data.milestones||[]).filter(m=>m.claim_status==='pending').forEach(m=>{const pendingClaim=document.createElement('small');pendingClaim.textContent='Voucher request submitted for '+m.milestone_points.toLocaleString()+' points · Awaiting Admin approval. Points are not deducted until approval.';rewardWallet.append(pendingClaim);});
      (data.milestones||[]).filter(m=>m.status==='approved'&&m.claim_status!=='pending'&&m.claim_status!=='approved').forEach(m=>{
        const item=document.createElement('div');item.style.cssText='display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap';
        const label=document.createElement('span');label.textContent=m.milestone_points.toLocaleString()+' points · '+(m.claim_status==='rejected'?'Claim rejected · points retained — you can try again':(m.voucher_code||'Approved voucher'));item.append(label);
        const redeem=document.createElement('button');redeem.type='button';redeem.textContent='Redeem '+m.milestone_points.toLocaleString()+' pts';redeem.addEventListener('click',async()=>{redeem.disabled=true;try{const accepted=await confirmRewardTerms('voucher');if(!accepted){redeem.disabled=false;return;}const {error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'redeem_coupon',milestone_id:m.id,terms_accepted:true,terms_version:REWARD_TERMS_VERSION}});if(error)throw error;await refreshRewards();}catch{redeem.disabled=false;message.textContent='This voucher cannot be redeemed right now. Check your available points and terms acceptance.';}});item.append(redeem);rewardWallet.append(item);
      });
      (data.cashouts||[]).slice(0,3).forEach(c=>{const line=document.createElement('small');line.textContent='Cash-out · '+c.status+' · '+new Date(c.requested_at).toLocaleDateString('en-ZA');rewardWallet.append(line)});}catch{rewardProgress.textContent='Rewards need an internet connection. You can still play for fun.';rewardFill.style.width='0%';rewardBest.textContent='Account best score temporarily unavailable';rewardHistory.textContent='Reconnect to load your reward history.';}
  }
  refreshRewards();
  document.addEventListener('account-ready',refreshRewards);document.addEventListener('account-cleared',refreshRewards);
  const lanes=[76,180,284]; let lane=1, score=0, seconds=30, running=false, items=[], lastSpawn=0, frame=0, raf=0, lastTime=0;
  let best=0; try{best=Number(localStorage.getItem('swifthaul-driver-dash-best')||0)}catch{}
  bestEl.textContent=best;
  function saveBestIfNeeded(){
    if(score<=best)return;
    best=score;bestEl.textContent=String(best);
    try{localStorage.setItem('swifthaul-driver-dash-best',String(best));}catch{}
  }
  function draw(){
    ctx.clearRect(0,0,360,480);
    ctx.fillStyle='#222a33';ctx.fillRect(0,0,360,480);
    ctx.fillStyle='#303a45';ctx.fillRect(26,0,308,480);
    ctx.strokeStyle='#7e8996';ctx.lineWidth=3;ctx.setLineDash([22,20]);
    ctx.beginPath();ctx.moveTo(128,0);ctx.lineTo(128,480);ctx.moveTo(232,0);ctx.lineTo(232,480);ctx.stroke();ctx.setLineDash([]);
    items.forEach(o=>{ctx.font=o.type==='tree'?'30px sans-serif':'26px sans-serif';ctx.textAlign='center';const glyph=o.type==='parcel'?'📦':o.type==='car'?'🚗':o.type==='tree'?'🌳':'🚧';ctx.fillText(glyph,lanes[o.lane],o.y)});
    ctx.font='38px sans-serif';ctx.textAlign='center';ctx.fillText('🚚',lanes[lane],410);
    ctx.fillStyle='#f4f6f8';ctx.font='12px system-ui';ctx.fillText('SWIFTHAUL DELIVERY RUN',180,24);
  }
  async function endGame(){
    running=false;cancelAnimationFrame(raf);playSound('over');startBtn.textContent='Play again';
    message.textContent='Run complete! You collected '+score+' parcel points.'+(score>best?' New personal best!':'');
    saveBestIfNeeded();
    if(rewardEligible&&rewardRoundId&&!rewardSubmitting){
      rewardSubmitting=true;
      try{
        const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'submit_round',round_id:rewardRoundId,score}});
        if(error)throw error;
        message.textContent+=' Reward points submitted for Admin verification.';
        await refreshRewards();
      }catch{message.textContent+=' Reward points could not be submitted; this run will not count.';}
      finally{rewardSubmitting=false;rewardRoundId=null;rewardEligible=false;}
    }
    draw();
  }
  function tick(now){
    if(!running)return;
    if(gamePaused)return;
    const dt=Math.min(40,now-lastTime||16);lastTime=now;frame+=dt;
    if(frame-lastSpawn>(hardMode?500:650)){items.push({lane:Math.floor(Math.random()*3),y:-20,type:hardMode?(Math.random()<.56?'parcel':Math.random()<.37?'cone':Math.random()<.5?'car':'tree'):(Math.random()<.68?'parcel':'cone')});lastSpawn=frame}
    items.forEach(o=>o.y+=dt*(hardMode?.29:.23));
    const hit=items.find(o=>o.y>375&&o.y<445&&o.lane===lane);
    if(hit){if(hit.type==='parcel'){playSound('pickup');score+=10;scoreEl.textContent=score;saveBestIfNeeded();items=items.filter(x=>x!==hit)}else{playSound('obstacle');score=Math.max(0,score-20);scoreEl.textContent=score;seconds=Math.max(0,seconds-3);timeEl.textContent=seconds;items=items.filter(x=>x!==hit);message.textContent='You hit an obstacle! −20 points and 3 seconds.'}}
    items=items.filter(o=>o.y<510);
    if(frame>=30000){endGame();return}
    timeEl.textContent=Math.max(0,Math.ceil((30000-frame)/1000));
    draw();raf=requestAnimationFrame(tick);
  }
  async function start(){cancelAnimationFrame(raf);rewardRoundId=null;rewardEligible=false;if(signedInCustomer()){if(!rewardSummary)await refreshRewards();try{const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'start_round'}});if(error)throw error;rewardRoundId=data.round_id;rewardEligible=true;}catch{message.textContent='Rewards connection unavailable — this run is for fun only.';}}hardMode=lifetimeRewardPoints>=15000;lane=1;score=0;seconds=30;frame=0;lastSpawn=0;lastTime=0;items=[];scoreEl.textContent='0';timeEl.textContent='30';running=true;playSound(hardMode?'level':'start');startBtn.textContent='Restart';message.textContent=hardMode?'Challenge stage unlocked! Faster traffic, cars and trees are on the road. Collect parcels and avoid collisions.':'Collect the parcels and avoid the cones!';raf=requestAnimationFrame(tick)}
  function move(dir){if(running)lane=Math.max(0,Math.min(2,lane+dir))}
  overlay.querySelector('[data-dash-left]').addEventListener('click',()=>move(-1));
  overlay.querySelector('[data-dash-right]').addEventListener('click',()=>move(1));
  startBtn.addEventListener('click',()=>{void start()});
  function close(){running=false;gamePaused=false;activeNotice=null;notice.hidden=true;cancelAnimationFrame(raf);overlay.hidden=true;document.body.classList.remove('driver-dash-open');launch.focus()}
  overlay.querySelector('.driver-dash-close').addEventListener('click',close);
  launch.addEventListener('click',()=>{overlay.hidden=false;document.body.classList.add('driver-dash-open');draw();overlay.querySelector('.driver-dash-close').focus()});
  overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
  document.addEventListener('keydown',e=>{if(overlay.hidden)return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)});
  let startX=null;canvas.addEventListener('touchstart',e=>{startX=e.touches[0].clientX},{passive:true});
  canvas.addEventListener('touchend',e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>18)move(dx<0?-1:1);startX=null},{passive:true});
  const launchHint = launch.querySelector('small');
  window.addEventListener('swifthaul:no-drivers',()=>{launch.hidden=false;if(launchHint)launchHint.textContent='No drivers showing nearby? Play a quick delivery run while you wait.'});
  window.addEventListener('swifthaul:drivers-available',()=>{launch.hidden=false;if(launchHint)launchHint.textContent='Take a quick delivery run while you explore SwiftHaul.'});
  let lastDriverNoticeAt=0;
  window.addEventListener('swifthaul:drivers-available',event=>{const now=Date.now();if(now-lastDriverNoticeAt<120000)return;lastDriverNoticeAt=now;showNotice({kind:'driver_available',title:'A driver is available nearby',body:'There are '+Number(event.detail&&event.detail.count||1)+' online driver(s) showing in this area. Open your booking to continue.',url:'#ordersContainer'});});
  window.addEventListener('swifthaul:dash-notification',event=>showNotice(event.detail||{}));
  window.addEventListener('swifthaul:customer-message',event=>{const d=event.detail||{};showNotice({kind:'message',title:(d.sender||'SwiftHaul')+' sent you a message',body:d.preview||d.body||'You have a new message. Open to read and reply.',url:d.url||'#ordersContainer'});});
  return true;
  }
  if (!boot()) {
    const observer = new MutationObserver(() => {
      if (boot()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();