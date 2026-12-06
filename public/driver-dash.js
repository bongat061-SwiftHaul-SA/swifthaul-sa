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
        <div class="driver-dash-heading"><p class="driver-dash-kicker">SWIFTHAUL MINI GAME</p><h2 id="driver-dash-title">Driver Dash</h2><p>Collect parcels. Avoid traffic, cars and trees. Beat your best score.</p></div>
        <div class="driver-dash-top-actions">
          <button type="button" class="driver-dash-menu-toggle" aria-expanded="false" aria-controls="driver-dash-info">Points &amp; rules <span aria-hidden="true">⌄</span></button>
          <button type="button" class="driver-dash-minimize" aria-label="Minimise game" title="Minimise">−</button>
          <button type="button" class="driver-dash-close" aria-label="Close game" title="Close">×</button>
        </div>
      </header>
      <div class="driver-dash-info" id="driver-dash-info" hidden>
        <div class="driver-dash-info-header"><div><p class="driver-dash-kicker">SWIFTHAUL DRIVER DASH</p><h3>Points &amp; rules</h3></div><button type="button" class="driver-dash-info-close" aria-label="Close points and rules" title="Close">×</button></div>
      <section class="driver-dash-rewards" data-dash-rewards hidden><strong>SwiftHaul Dash Rewards</strong><p data-reward-progress>Sign in to earn reward points.</p><div class="driver-dash-reward-track"><span data-reward-fill></span></div><small data-reward-best>Account best score: —</small><p data-reward-history class="driver-dash-reward-history">Your reward milestones will appear here.</p><div data-reward-wallet style="display:grid;gap:8px;margin-top:12px"></div><p class="driver-dash-reward-note">Milestone vouchers: 1,000 pts = R10 · 2,500 pts = R20 · 5,000 pts = R40. Cash-out: R150 at 15,000 eligible available points, upgraded to R500 at 25,000. Daily play bonus: +50 once per day; +25 extra on every 5th consecutive day. Stages unlock at 5,000, 10,000 and 15,000 lifetime eligible points.</p><p class="driver-dash-ad-daily-status" data-ad-reward-counter role="status" aria-live="polite">Loading today’s rewarded-ad allowance…</p></section>
      <section class="driver-dash-rules"><strong>How to play &amp; rules</strong><ul><li>Each delivery run lasts 60 seconds.</li><li>Use the left and right arrows, or swipe on the road, to steer.</li><li>Collect parcels for +10 game points and coins for +20 game points.</li><li>Stages unlock at 5,000, 10,000 and 15,000 eligible lifetime Dash points. Previously unlocked stages stay unlocked.</li><li>From Stage 2, traffic includes other cars. Collisions deduct 20 game points.</li><li>AdMob Game Boost Points are separate and can only be used for in-game assistance; they never count towards vouchers or cash-out.</li><li>Offline play remains available, but offline rounds do not submit account rewards.</li><li>Voucher redemptions spend available points. Cash-out is R150 at 15,000 available points and upgrades to R500 at 25,000.</li></ul></section>
      </div>
      <div class="driver-dash-stage-picker" data-stage-picker aria-label="Choose an unlocked game stage"></div>
      <div class="driver-dash-stats"><span>Score <strong data-dash-score>0</strong></span><span>Time <strong data-dash-time>60</strong>s</span><span>Best <strong data-dash-best>0</strong></span></div>
      <div class="driver-dash-boost-strip"><span>🎮 Game Boost Points</span><strong data-game-boost-count>0</strong><small>AdMob rewards · game assistance only</small></div>
      <canvas class="driver-dash-canvas" width="360" height="480" aria-label="Delivery van game. Collect parcels and coins, steer around cars and obstacles."></canvas>
      <p class="driver-dash-message" role="status" aria-live="polite">Tap Start, then steer left and right to collect parcels.</p>
      <div class="driver-dash-controls"><button type="button" data-dash-left aria-label="Steer left">←</button><button type="button" data-dash-start>Start game</button><button type="button" data-dash-right aria-label="Steer right">→</button></div>
      <div class="driver-dash-banner-control" data-game-banner-control hidden><span>ADVERTISEMENT · Banner below game</span><button type="button" data-close-game-banner aria-label="Close advertisement">× Close ad</button></div>
      <p class="driver-dash-footnote">Game points can earn customer rewards, but never affect delivery prices, driver matching or driver earnings.</p>
    </div>`;
  document.body.append(overlay);
  const canvas=overlay.querySelector('canvas'), ctx=canvas.getContext('2d');
  const stagePicker=overlay.querySelector('[data-stage-picker]');
  const gameBoostCounter=overlay.querySelector('[data-game-boost-count]');
  const scoreEl=overlay.querySelector('[data-dash-score]'), timeEl=overlay.querySelector('[data-dash-time]'), bestEl=overlay.querySelector('[data-dash-best]');
  const startBtn=overlay.querySelector('[data-dash-start]'), message=overlay.querySelector('.driver-dash-message');
  const rewardsPanel=overlay.querySelector('[data-dash-rewards]'), rewardProgress=overlay.querySelector('[data-reward-progress]'), rewardFill=overlay.querySelector('[data-reward-fill]'), rewardBest=overlay.querySelector('[data-reward-best]'), rewardHistory=overlay.querySelector('[data-reward-history]'), rewardWallet=overlay.querySelector('[data-reward-wallet]');
  let rewardRoundId=null, rewardEligible=false, rewardSubmitting=false, rewardSummary=null, lifetimeRewardPoints=0, gameBoostPoints=0, selectedStage=1, maxUnlockedStage=1;
  const REWARD_TERMS_VERSION='2026-12-05-v1';
  const CASHOUT_TERMS_VERSION='2026-12-06-v1';
  function confirmRewardTerms(action){
    return new Promise(resolve=>{
      const voucher=action==='voucher';
      const modal=document.createElement('section');
      modal.className='driver-dash-terms-overlay';
      modal.setAttribute('role','dialog');
      modal.setAttribute('aria-modal','true');
      modal.setAttribute('aria-labelledby','driver-dash-terms-title');
      const heading=voucher?'Dash Rewards voucher Terms and Conditions':'Dash Rewards cash-out Terms and Conditions';
      const details=voucher
        ? '<p>Before a voucher is issued, please review how Dash Rewards works:</p><ul><li>Points are earned only from completed, eligible Driver Dash rounds while you are signed in. Guest and offline games do not earn account rewards.</li><li>Voucher milestones are 1,000 points for R10, 2,500 points for R20 and 5,000 points for R40. The 5,000-point cycle then restarts; lifetime points remain.</li><li>Earn +50 daily bonus points once per day, plus +25 extra on every fifth consecutive day you complete an eligible round.</li><li>Cash-out unlocks at 15,000 available, unspent points for R150 and automatically upgrades to R500 at 25,000 points. You may claim only one amount per cycle. After payment, available points reset to zero; lifetime progress, unlocked stages and highest-ever score remain saved.</li><li>Claiming a voucher deducts the milestone points from your available balance. The voucher code is issued immediately after you accept these terms; no Admin approval is needed.</li><li>Use the code in the SwiftHaul booking checkout. It applies to one delivery booking with a quoted delivery total of at least R200.</li><li>The discount cannot exceed the voucher value or reduce the amount payable below R1. Each voucher can be used once and is not a cash payout.</li></ul>'
        : '<p>Please review the cash-out rules before requesting payment:</p><ul><li>At 15,000 available, unspent eligible points, you may request R150.</li><li>If you leave the R150 unclaimed and reach 25,000 available points, it upgrades to R500. R500 is the maximum cash-out per earning cycle.</li><li>You can claim either R150 or R500, never both in the same cycle.</li><li>Paid cash-out resets available points to zero. Lifetime earned points, unlocked stages and highest-ever game score remain saved.</li><li>Cash-out requests are reviewed by SwiftHaul Admin. Your points are held while a request is pending; rejection leaves them available.</li></ul>';
      modal.innerHTML='<div class="driver-dash-terms-dialog"><div class="driver-dash-terms-heading"><p class="driver-dash-kicker">PLEASE READ BEFORE CONTINUING</p><h3 id="driver-dash-terms-title">'+heading+'</h3></div><div class="driver-dash-terms-copy">'+details+'</div><label class="driver-dash-terms-check"><input type="checkbox" data-reward-terms-check><span>I have read and agree to the Terms and Conditions above.</span></label><div class="driver-dash-terms-actions"><button type="button" data-terms-cancel>Cancel</button><button type="button" data-terms-accept disabled>'+(voucher?'Accept & issue voucher':'Accept & request cash-out')+'</button></div></div>';
      const check=modal.querySelector('[data-reward-terms-check]');
      const accept=modal.querySelector('[data-terms-accept]');
      const finish=value=>{modal.remove();resolve(value);};
      check.addEventListener('change',()=>{accept.disabled=!check.checked;});
      modal.querySelector('[data-terms-cancel]').addEventListener('click',()=>finish(false));
      accept.addEventListener('click',()=>{if(check.checked)finish(true);});
      modal.addEventListener('click',event=>{if(event.target===modal)finish(false);});
      modal.addEventListener('keydown',event=>{if(event.key==='Escape')finish(false);});
      document.body.append(modal);
      check.focus();
    });
  }
  function playMilestoneChime(){
    try{const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;const audio=new AudioCtx();const now=audio.currentTime;[659.25,783.99,987.77].forEach((hz,i)=>{const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,now+i*.13);gain.gain.exponentialRampToValueAtTime(.12,now+i*.13+.025);gain.gain.exponentialRampToValueAtTime(.0001,now+i*.13+.22);osc.connect(gain);gain.connect(audio.destination);osc.start(now+i*.13);osc.stop(now+i*.13+.24);});setTimeout(()=>audio.close().catch(()=>{}),900);}catch{}
  }
  function showMilestoneCongratulations(milestones){
    if(!milestones.length)return;
    const m=milestones.sort((a,b)=>Number(a.milestone_points)-Number(b.milestone_points))[0];
    const points=Number(m.milestone_points),value=Number(m.reward_cents||0)/100;
    const banner=document.createElement('section');banner.className='driver-dash-milestone-overlay';banner.setAttribute('role','dialog');banner.setAttribute('aria-modal','true');banner.setAttribute('aria-labelledby','driver-dash-milestone-title');
    const card=document.createElement('div');card.className='driver-dash-milestone-card';
    const close=document.createElement('button');close.type='button';close.className='driver-dash-milestone-close';close.setAttribute('aria-label','Close congratulations');close.textContent='×';
    const kicker=document.createElement('p');kicker.className='driver-dash-kicker';kicker.textContent='SWIFTHAUL DASH REWARDS';
    const title=document.createElement('h3');title.id='driver-dash-milestone-title';title.textContent='🎉 Congratulations!';
    const copy=document.createElement('p');copy.textContent='You have reached the '+points.toLocaleString()+'-point milestone and unlocked a R'+value.toFixed(0)+' delivery voucher.';
    const note=document.createElement('small');note.textContent='Your milestone is ready in Points & rules. Choose Redeem when you want to issue your voucher. Closing this message does not use or remove your points.';
    const actions=document.createElement('div');actions.className='driver-dash-milestone-actions';
    const view=document.createElement('button');view.type='button';view.textContent='View reward';view.addEventListener('click',()=>{banner.remove();infoPanel.hidden=false;menuToggle.setAttribute('aria-expanded','true');menuToggle.querySelector('span').textContent='⌃';overlay.querySelector('.driver-dash-info-close').focus();});
    const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Close';dismiss.addEventListener('click',()=>banner.remove());
    close.addEventListener('click',()=>banner.remove());banner.addEventListener('click',e=>{if(e.target===banner)banner.remove();});banner.addEventListener('keydown',e=>{if(e.key==='Escape')banner.remove();});
    actions.append(view,dismiss);card.append(close,kicker,title,copy,note,actions);banner.append(card);overlay.append(banner);close.focus();playMilestoneChime();
  }
  function signedInCustomer(){return document.body.dataset.authState==='authenticated'&&document.body.dataset.guestPreview!=='true'&&!!window.swiftHaulSupabase;}
  async function refreshAdRewardDailyStatus(){
    const counter=overlay.querySelector('[data-ad-reward-counter]');
    if(!counter)return;
    if(!signedInCustomer()){counter.textContent='Sign in to view your daily rewarded-ad allowance.';return;}
    counter.textContent='Loading today’s rewarded-ad allowance…';
    try{
      const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{method:'POST',body:{action:'ad_reward_daily_status'}});
      if(error)throw error;
      counter.textContent=Number(data.used_today||0)+' of 3 rewarded ads used today · '+Number(data.remaining_today||0)+' remaining · '+Number(data.points_earned_today||0)+' Game Boost Points earned from ads today. Rewarded video playback is available in the Android app.';
    }catch{
      counter.textContent='Daily ad counter is temporarily unavailable. Reconnect and open Points & rules again.';
    }
  }
  async function refreshRewards(options={}){
    void refreshAdRewardDailyStatus();
    rewardsPanel.hidden=false;
    if(!signedInCustomer()){gameBoostPoints=0;if(gameBoostCounter)gameBoostCounter.textContent='0';rewardProgress.textContent='Sign in to earn reward points. Guest and offline games are for fun only.';rewardFill.style.width='0%';rewardBest.textContent='Account best score: sign in to view';rewardHistory.textContent='Sign in to see your saved points and available vouchers.';rewardWallet.replaceChildren();return;}
    try{const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{method:'GET'});if(error)throw error;const previousMilestoneIds=options.previousMilestoneIds||new Set();const newMilestones=options.announceNew?(data.milestones||[]).filter(m=>!previousMilestoneIds.has(m.id)&&[1000,2500,5000].includes(Number(m.milestone_points))):[];rewardSummary=data;const s=data.summary||{};lifetimeRewardPoints=Number(s.lifetime_points||0);gameBoostPoints=Number(s.game_boost_points||0);if(gameBoostCounter)gameBoostCounter.textContent=gameBoostPoints.toLocaleString();const oldUnlockedStage=maxUnlockedStage;maxUnlockedStage=lifetimeRewardPoints>=15000?4:lifetimeRewardPoints>=10000?3:lifetimeRewardPoints>=5000?2:1;if(selectedStage>maxUnlockedStage)selectedStage=maxUnlockedStage;renderStagePicker();if(options.announceNew&&maxUnlockedStage>oldUnlockedStage)showStageUnlock(maxUnlockedStage);const pts=Number(s.cycle_points||0);rewardProgress.textContent='Voucher cycle '+(s.cycle_number||1)+': '+pts.toLocaleString()+' / 5,000 pts · Lifetime '+Number(s.lifetime_points||0).toLocaleString()+' pts · Cash-out: '+Number(s.available_points||0).toLocaleString()+' / 25,000 unused pts';rewardFill.style.width=Math.min(100,pts/50)+'%';rewardBest.textContent='Account best score: '+Number(s.best_score||0).toLocaleString()+' · All-time personal best';if(Number(s.best_score||0)>best){best=Number(s.best_score||0);bestEl.textContent=String(best);try{localStorage.setItem('swifthaul-driver-dash-best',String(best));}catch{}}const pending=(data.milestones||[]).filter(m=>m.status==='pending');if(pending.length)rewardProgress.textContent+=' · '+pending.length+' earlier milestone(s) under review';rewardHistory.textContent=(data.milestones||[]).slice(0,6).map(m=>m.milestone_points.toLocaleString()+' points: '+(m.status==='approved'?'Ready to claim':m.status==='pending'?'Under review':m.status==='rejected'?'Not approved':m.status==='forfeited'?'Forfeited after cash-out':'Voucher issued')).join('  |  ')||'No reward milestones reached yet.';
      rewardWallet.replaceChildren();
      if(newMilestones.length)showMilestoneCongratulations(newMilestones);
      const balance=document.createElement('p');balance.textContent='Cash-out and voucher-eligible points: '+Number(s.available_points||0).toLocaleString()+' · Points used: '+Number(s.points_spent||0).toLocaleString();rewardWallet.append(balance);
      const boostBalance=document.createElement('p');boostBalance.className='driver-dash-game-boost-balance';boostBalance.textContent='🎮 Game Boost Points: '+Number(s.game_boost_points||0).toLocaleString()+' · AdMob rewards for in-game assistance only';rewardWallet.append(boostBalance);
      const availablePoints=Number(s.available_points||0);
      const cashoutSection=document.createElement('section');cashoutSection.className='driver-dash-cashout-showcase';cashoutSection.setAttribute('aria-label','R150 to R500 cash-out challenge');
      const visual=document.createElement('div');visual.className='driver-dash-cashout-visual';visual.setAttribute('aria-hidden','true');
      const coinStack=document.createElement('div');coinStack.className='driver-dash-cashout-coins';
      for(let i=0;i<4;i++){const coin=document.createElement('span');coin.className='driver-dash-cashout-coin';coin.textContent='R';coinStack.append(coin);}
      const cashoutUnlocked=availablePoints>=15000;const maxCashoutUnlocked=availablePoints>=25000;const cashoutAmount=maxCashoutUnlocked?500:150;
      const vault=document.createElement('div');vault.className='driver-dash-cashout-vault';vault.innerHTML='<span class="driver-dash-vault-ring"></span><span class="driver-dash-vault-core">R'+cashoutAmount+'</span>';
      visual.append(coinStack,vault);
      const details=document.createElement('div');details.className='driver-dash-cashout-details';
      const tag=document.createElement('span');tag.className='driver-dash-cashout-tag';tag.textContent='THE BIG REWARD';
      const heading=document.createElement('h4');heading.textContent=maxCashoutUnlocked?'Your R500 maximum cash-out is unlocked':cashoutUnlocked?'Your R150 cash-out is unlocked':'Unlock your R150 cash-out';
      const intro=document.createElement('p');intro.textContent='Reach 15,000 available points for R150. Leave it unclaimed and continue to 25,000 points to upgrade automatically to R500.';
      const progressLabel=document.createElement('div');progressLabel.className='driver-dash-cashout-progress-label';
      const progressText=document.createElement('strong');progressText.textContent=availablePoints.toLocaleString()+' / 25,000 points';
      const percent=document.createElement('span');percent.textContent=Math.min(100,availablePoints/250)+'%';progressLabel.append(progressText,percent);
      const track=document.createElement('div');track.className='driver-dash-cashout-track';track.setAttribute('role','progressbar');track.setAttribute('aria-label','Progress towards R150 cash-out');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','25000');track.setAttribute('aria-valuenow',String(Math.min(25000,availablePoints)));
      const fill=document.createElement('span');fill.style.width=Math.min(100,availablePoints/250)+'%';track.append(fill);
      const remaining=document.createElement('p');remaining.className='driver-dash-cashout-remaining';remaining.textContent=maxCashoutUnlocked?'R500 unlocked — this is the maximum cash-out for this cycle.':cashoutUnlocked?'R150 unlocked · '+(25000-availablePoints).toLocaleString()+' more available points upgrades it to R500.':(15000-availablePoints).toLocaleString()+' more available points to unlock R150.';
      const foot=document.createElement('small');foot.textContent='Cash-out is separate from R10, R20 and R40 vouchers. Redeemed voucher points do not count. Only one cash-out per cycle; paid cash-out resets available points to zero while preserving lifetime progress, stages and best score.';
      details.append(tag,heading,intro,progressLabel,track,remaining,foot);cashoutSection.append(visual,details);rewardWallet.append(cashoutSection);
      const activeCashout=(data.cashouts||[]).some(c=>c.status==='pending');
      const latestRejectedCashout=(data.cashouts||[]).find(c=>c.status==='rejected');
      const cashoutPromptKey=String(s.cycle_number||1)+':'+(maxCashoutUnlocked?'R500':'R150')+':'+String(latestRejectedCashout?.id||'none');
      let cashoutPromptDismissed=false;try{cashoutPromptDismissed=localStorage.getItem('swifthaul-dash-cashout-dismissed')===cashoutPromptKey;}catch{}
      if(Number(s.available_points||0)>=15000&&!activeCashout&&!cashoutPromptDismissed){
        const prompt=document.createElement('div');prompt.style.cssText='padding:12px;border:1px solid #8b929b;border-radius:12px;display:grid;gap:8px';
        const promptText=document.createElement('strong');promptText.textContent=maxCashoutUnlocked?'You have reached 25,000 available points. Your cash-out has upgraded to R500, the maximum for this cycle.':'You have reached 15,000 available points and unlocked R150. Keep collecting to upgrade it to R500 at 25,000 points.';prompt.append(promptText);
        const keep=document.createElement('button');keep.type='button';keep.textContent='Keep my points';keep.addEventListener('click',()=>{try{localStorage.setItem('swifthaul-dash-cashout-dismissed',cashoutPromptKey);}catch{}prompt.remove();const n=document.createElement('small');n.textContent='Your points remain available. You can request a cash-out later.';rewardWallet.append(n)});prompt.append(keep);
        const cash=document.createElement('button');cash.type='button';cash.className='primary';cash.textContent='Request R'+cashoutAmount+' cash-out';cash.addEventListener('click',async()=>{cash.disabled=true;try{const accepted=await confirmRewardTerms('cashout');if(!accepted){cash.disabled=false;return;}const {error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'request_cashout',terms_accepted:true,terms_version:CASHOUT_TERMS_VERSION}});if(error)throw error;await refreshRewards();}catch{cash.disabled=false;message.textContent='Cash-out request could not be submitted. Your points have not been deducted.';}});prompt.append(cash);rewardWallet.append(prompt);
      } else if(activeCashout){const pending=document.createElement('p');pending.textContent='R150 cash-out request submitted. Your points are held while Admin reviews it.';rewardWallet.append(pending);}
      (data.milestones||[]).filter(m=>m.status==='redeemed'&&!m.voucher_applied_booking_waybill&&m.voucher_code).forEach(m=>{
        const ready=document.createElement('div');ready.style.cssText='display:grid;gap:5px;padding:10px;border:1px solid #8b929b;border-radius:10px';
        const label=document.createElement('strong');label.textContent='Ready to use · R'+(Number(m.reward_cents||0)/100).toFixed(0)+' off a R200+ delivery';ready.append(label);
        const code=document.createElement('code');code.textContent=m.voucher_code;ready.append(code);
        const copy=document.createElement('button');copy.type='button';copy.textContent='Copy voucher code';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(m.voucher_code);copy.textContent='Copied';}catch{copy.textContent='Select and copy the code above';}});ready.append(copy);
        rewardWallet.append(ready);
      });
      (data.milestones||[]).filter(m=>m.voucher_applied_booking_waybill).forEach(m=>{const used=document.createElement('small');used.textContent='Voucher '+m.voucher_code+' applied to booking '+m.voucher_applied_booking_waybill;rewardWallet.append(used)});
      (data.milestones||[]).filter(m=>m.status==='approved').forEach(m=>{
        const item=document.createElement('div');item.style.cssText='display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap';
        const label=document.createElement('span');label.textContent=m.milestone_points.toLocaleString()+' points · '+(m.voucher_code||'Approved voucher');item.append(label);
        const redeem=document.createElement('button');redeem.type='button';redeem.textContent='Redeem '+m.milestone_points.toLocaleString()+' pts';redeem.addEventListener('click',async()=>{redeem.disabled=true;try{const accepted=await confirmRewardTerms('voucher');if(!accepted){redeem.disabled=false;return;}const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'redeem_coupon',milestone_id:m.id,terms_accepted:true,terms_version:REWARD_TERMS_VERSION}});if(error)throw error;const code=data?.result?.voucher_code;if(code)message.textContent='Voucher '+code+' issued successfully. Copy it below or enter it at booking checkout.';await refreshRewards();}catch{redeem.disabled=false;message.textContent='This voucher cannot be redeemed right now. Check your available points and terms acceptance.';}});item.append(redeem);rewardWallet.append(item);
      });
      (data.cashouts||[]).slice(0,3).forEach(c=>{
        const card=document.createElement('section');card.className='driver-dash-cashout-history';
        const heading=document.createElement('strong');
        const detail=document.createElement('p');
        const date=document.createElement('small');
        const status=String(c.status||'').toLowerCase();
        if(status==='pending'){
          heading.textContent='R'+(Number(c.amount_cents||15000)/100).toFixed(0)+' cash-out request under Admin review';
          detail.textContent='Your available points are held while the request is reviewed. They have not been deducted.';
        }else if(status==='paid'){
          heading.textContent='R'+(Number(c.amount_cents||15000)/100).toFixed(0)+' cash-out marked paid';
          detail.textContent='Your unused points were forfeited and your cash-out cycle has reset.';
        }else if(status==='rejected'){
          heading.textContent='R'+(Number(c.amount_cents||15000)/100).toFixed(0)+' cash-out request not approved';
          detail.textContent='Your unused points remain available. You can request again when eligible.';
        }else{
          heading.textContent='R'+(Number(c.amount_cents||15000)/100).toFixed(0)+' cash-out update';
          detail.textContent='Check back for the latest status of your request.';
        }
        date.textContent='Requested '+new Date(c.requested_at).toLocaleDateString('en-ZA');
        card.append(heading,detail,date);
        if(c.admin_note){const note=document.createElement('small');note.textContent='Admin note: '+c.admin_note;card.append(note);}
        rewardWallet.append(card);
      });}catch{rewardProgress.textContent='Rewards need an internet connection. You can still play for fun.';rewardFill.style.width='0%';rewardBest.textContent='Account best score temporarily unavailable';rewardHistory.textContent='Reconnect to load your reward history.';}
  }
  refreshRewards();
  document.addEventListener('account-ready',refreshRewards);document.addEventListener('account-cleared',refreshRewards);document.addEventListener('swifthaul:refresh-dash-rewards',refreshRewards);
  const lanes=[76,180,284]; let lane=1, score=0, seconds=60, running=false, items=[], lastSpawn=0, frame=0, raf=0, lastTime=0;
  let best=0; try{best=Number(localStorage.getItem('swifthaul-driver-dash-best')||0)}catch{}
  bestEl.textContent=best;
  function saveBestIfNeeded(){
    if(score<=best)return;
    best=score;bestEl.textContent=String(best);
    try{localStorage.setItem('swifthaul-driver-dash-best',String(best));}catch{}
  }
  function renderStagePicker(){
    if(!stagePicker)return;
    const stages=[{id:1,name:'Rookie Driver',points:0},{id:2,name:'City Driver',points:5000},{id:3,name:'Highway Pro',points:10000},{id:4,name:'SwiftHaul Legend',points:15000}];
    stagePicker.replaceChildren();
    stages.forEach(stage=>{
      const button=document.createElement('button');button.type='button';button.className='driver-dash-stage-option'+(selectedStage===stage.id?' is-active':'');button.disabled=stage.id>maxUnlockedStage||running;button.textContent=(stage.id>maxUnlockedStage?'🔒 ':'')+'Stage '+stage.id+' · '+stage.name;
      if(stage.id>1)button.title='Unlock at '+stage.points.toLocaleString()+' lifetime Dash points';
      button.addEventListener('click',()=>{if(stage.id<=maxUnlockedStage&&!running){selectedStage=stage.id;renderStagePicker();message.textContent='Stage '+stage.id+' selected: '+stage.name+'. Ready for a 60-second run.';}});
      stagePicker.append(button);
    });
  }
  function showStageUnlock(stage){
    const names={2:'City Driver',3:'Highway Pro',4:'SwiftHaul Legend'};
    const pop=document.createElement('section');pop.className='driver-dash-milestone-overlay';pop.setAttribute('role','dialog');pop.setAttribute('aria-modal','true');
    const card=document.createElement('div');card.className='driver-dash-milestone-card';
    const title=document.createElement('h3');title.textContent='🎉 Congratulations!';
    const copy=document.createElement('p');copy.textContent='You have unlocked Stage '+stage+' — '+names[stage]+'. New roads and tougher traffic are waiting!';
    const button=document.createElement('button');button.type='button';button.textContent='Play Stage '+stage;button.addEventListener('click',()=>{selectedStage=stage;renderStagePicker();pop.remove();message.textContent='Stage '+stage+' selected. Tap Start game when ready.';});
    const close=document.createElement('button');close.type='button';close.textContent='Close';close.addEventListener('click',()=>pop.remove());
    card.append(title,copy,button,close);pop.append(card);overlay.append(pop);playMilestoneChime();
  }
  renderStagePicker();
  function draw(){
    ctx.clearRect(0,0,360,480);
    ctx.fillStyle='#222a33';ctx.fillRect(0,0,360,480);
    ctx.fillStyle='#303a45';ctx.fillRect(26,0,308,480);
    ctx.strokeStyle='#7e8996';ctx.lineWidth=3;ctx.setLineDash([22,20]);
    ctx.beginPath();ctx.moveTo(128,0);ctx.lineTo(128,480);ctx.moveTo(232,0);ctx.lineTo(232,480);ctx.stroke();ctx.setLineDash([]);
    items.forEach(o=>{ctx.font=o.type==='tree'?'30px sans-serif':'26px sans-serif';ctx.textAlign='center';const glyph=o.type==='parcel'?'📦':o.type==='coin'?'🪙':o.type==='car'?'🚗':o.type==='tree'?'🌳':o.type==='barrier'?'🚧':'🚧';ctx.fillText(glyph,lanes[o.lane],o.y)});
    ctx.font='38px sans-serif';ctx.textAlign='center';ctx.fillText('🚚',lanes[lane],410);
    ctx.fillStyle='#f4f6f8';ctx.font='12px system-ui';ctx.fillText('SWIFTHAUL DELIVERY RUN',180,24);
  }
  async function endGame(){
    running=false;cancelAnimationFrame(raf);renderStagePicker();startBtn.textContent='Play again';
    message.textContent='Run complete! Your final game score is '+score+' points.'+(score>best?' New personal best!':'');
    saveBestIfNeeded();
    if(rewardEligible&&rewardRoundId&&!rewardSubmitting){
      rewardSubmitting=true;
      try{
        const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'submit_round',round_id:rewardRoundId,score}});
        if(error)throw error;
        message.textContent+=' Your reward points have been saved automatically to your account.';
        const previousMilestoneIds=new Set((rewardSummary?.milestones||[]).map(m=>m.id));
        await refreshRewards({announceNew:true,previousMilestoneIds});
      }catch{message.textContent+=' Reward points could not be submitted; this run will not count.';}
      finally{rewardSubmitting=false;rewardRoundId=null;rewardEligible=false;}
    }
    draw();
  }
  function tick(now){
    if(!running)return;
    const dt=Math.min(40,now-lastTime||16);lastTime=now;frame+=dt;
    const config={1:{spawn:720,speed:.23,car:.0,barrier:.0,tree:.08},2:{spawn:620,speed:.25,car:.22,barrier:.0,tree:.08},3:{spawn:520,speed:.28,car:.30,barrier:.08,tree:.10},4:{spawn:430,speed:.32,car:.36,barrier:.16,tree:.12}}[selectedStage];
    if(frame-lastSpawn>config.spawn){const r=Math.random();let type;if(r<.30)type='parcel';else if(r<.48)type='coin';else if(r<.48+config.car)type='car';else if(r<.48+config.car+config.barrier)type='barrier';else if(r<.48+config.car+config.barrier+config.tree)type='tree';else type='cone';items.push({lane:Math.floor(Math.random()*3),y:-20,type});lastSpawn=frame;}
    items.forEach(o=>o.y+=dt*config.speed);
    const hit=items.find(o=>o.y>375&&o.y<445&&o.lane===lane);
    if(hit){if(hit.type==='parcel'||hit.type==='coin'){score+=hit.type==='coin'?20:10;scoreEl.textContent=score;saveBestIfNeeded();items=items.filter(x=>x!==hit)}else{score=Math.max(0,score-20);scoreEl.textContent=score;items=items.filter(x=>x!==hit);message.textContent=hit.type==='car'?'Traffic collision! −20 game points.':'Obstacle hit! −20 game points.'}}
    items=items.filter(o=>o.y<510);
    if(frame>=60000){endGame();return}
    timeEl.textContent=Math.max(0,Math.ceil((60000-frame)/1000));
    draw();raf=requestAnimationFrame(tick);
  }
  async function start(){cancelAnimationFrame(raf);rewardRoundId=null;rewardEligible=false;if(signedInCustomer()){if(!rewardSummary)await refreshRewards();try{const {data,error}=await window.swiftHaulSupabase.functions.invoke('customer-dash-rewards',{body:{action:'start_round',stage:selectedStage}});if(error)throw error;rewardRoundId=data.round_id;rewardEligible=true;}catch{message.textContent='Rewards connection unavailable — this run is for fun only.';}}lane=1;score=0;seconds=60;frame=0;lastSpawn=0;lastTime=0;items=[];scoreEl.textContent='0';timeEl.textContent='60';running=true;renderStagePicker();startBtn.textContent='Restart';message.textContent=['','Rookie Driver: collect parcels and coins, and avoid cones.','City Driver: watch for moving traffic!','Highway Pro: faster traffic and road barriers.','SwiftHaul Legend: heavy traffic and rapid obstacles.'][selectedStage];raf=requestAnimationFrame(tick)}
  function move(dir){if(running)lane=Math.max(0,Math.min(2,lane+dir))}
  const bannerControl=overlay.querySelector('[data-game-banner-control]');
  overlay.querySelector('[data-close-game-banner]').addEventListener('click',()=>document.dispatchEvent(new Event('swifthaul:driver-dash-banner-hide')));
  overlay.querySelector('[data-dash-left]').addEventListener('click',()=>move(-1));
  overlay.querySelector('[data-dash-right]').addEventListener('click',()=>move(1));
  startBtn.addEventListener('click',()=>{void start()});
  function close(){running=false;cancelAnimationFrame(raf);document.dispatchEvent(new Event('swifthaul:driver-dash-banner-hide'));overlay.hidden=true;overlay.classList.remove('driver-dash-immersive','driver-dash-minimized');infoPanel.hidden=true;menuToggle.setAttribute('aria-expanded','false');menuToggle.querySelector('span').textContent='⌄';document.body.classList.remove('driver-dash-open');if(document.fullscreenElement===overlay&&document.exitFullscreen){document.exitFullscreen().catch(()=>{});}launch.focus()}
  overlay.querySelector('.driver-dash-close').addEventListener('click',close);
  const infoPanel=overlay.querySelector('#driver-dash-info');
  const menuToggle=overlay.querySelector('.driver-dash-menu-toggle');
  menuToggle.addEventListener('click',()=>{const open=infoPanel.hidden;infoPanel.hidden=!open;menuToggle.setAttribute('aria-expanded',String(open));menuToggle.querySelector('span').textContent=open?'⌃':'⌄';if(open)overlay.querySelector('.driver-dash-info-close').focus();});
  const minimizeButton=overlay.querySelector('.driver-dash-minimize');
  function leaveGameVisible(){overlay.hidden=true;overlay.classList.remove('driver-dash-immersive','driver-dash-minimized');infoPanel.hidden=true;menuToggle.setAttribute('aria-expanded','false');menuToggle.querySelector('span').textContent='⌄';document.body.classList.remove('driver-dash-open');if(document.fullscreenElement&&document.exitFullscreen){document.exitFullscreen().catch(()=>{});}launch.focus();}
  minimizeButton.addEventListener('click',()=>{running=false;cancelAnimationFrame(raf);document.dispatchEvent(new Event('swifthaul:driver-dash-banner-hide'));leaveGameVisible();});
  overlay.querySelector('.driver-dash-info-close').addEventListener('click',()=>{infoPanel.hidden=true;menuToggle.setAttribute('aria-expanded','false');menuToggle.querySelector('span').textContent='⌄';menuToggle.focus();});
  launch.addEventListener('click',()=>{overlay.hidden=false;document.dispatchEvent(new Event('swifthaul:driver-dash-banner-show'));overlay.classList.add('driver-dash-immersive');overlay.classList.remove('driver-dash-minimized');infoPanel.hidden=true;menuToggle.setAttribute('aria-expanded','false');menuToggle.querySelector('span').textContent='⌄';minimizeButton.textContent='−';document.body.classList.add('driver-dash-open');draw();overlay.querySelector('.driver-dash-close').focus();if(overlay.requestFullscreen){overlay.requestFullscreen().catch(()=>{});}});
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&!overlay.hidden)overlay.classList.add('driver-dash-immersive');});
  overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
  document.addEventListener('keydown',e=>{if(overlay.hidden)return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)});
  let startX=null;canvas.addEventListener('touchstart',e=>{startX=e.touches[0].clientX},{passive:true});
  canvas.addEventListener('touchend',e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>18)move(dx<0?-1:1);startX=null},{passive:true});
  const launchHint = launch.querySelector('small');
  window.addEventListener('swifthaul:no-drivers',()=>{launch.hidden=false;if(launchHint)launchHint.textContent='No drivers showing nearby? Play a quick delivery run while you wait.'});
  window.addEventListener('swifthaul:drivers-available',()=>{launch.hidden=false;if(launchHint)launchHint.textContent='Take a quick delivery run while you explore SwiftHaul.'});
  return true;
  }
  if (!boot()) {
    const observer = new MutationObserver(() => {
      if (boot()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();