import { Capacitor } from '@capacitor/core';
import { AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize } from '@capacitor-community/admob';
const PRODUCTION_REWARDED_UNIT='ca-app-pub-3147406245010207/3903796306';
const GOOGLE_TEST_REWARDED_UNIT='ca-app-pub-3940256099942544/5224354917';
const PRODUCTION_BANNER_UNIT='ca-app-pub-3147406245010207/4727978728';
const GOOGLE_TEST_BANNER_UNIT='ca-app-pub-3940256099942544/6300978111';
const TEST_BUILD=__SWIFTHAUL_AD_TEST_MODE__;
let adsReady=false, initializing=null, active=false, bannerDismissed=false, bannerHeight=0, bannerClose=null, bannerShown=false, bannerListener=null;
const nativeAndroid=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
const setStatus=(node,message)=>{if(node)node.textContent=message;};
async function initializeAds(){
 if(!nativeAndroid())throw new Error('Rewarded ads are available in the Android app only.');
 if(adsReady)return true;
 if(initializing)return initializing;
 initializing=(async()=>{
  let consent=await AdMob.requestConsentInfo();
  if(consent.isConsentFormAvailable&&consent.status===AdmobConsentStatus.REQUIRED)consent=await AdMob.showConsentForm();
  if(!consent.canRequestAds)throw new Error('Ad consent is required before ads can be loaded.');
  await AdMob.initialize();adsReady=true;return true;
 })();
 try{return await initializing;}finally{initializing=null;}
}
async function invoke(action,payload={}){
 const client=window.swiftHaulSupabase;
 if(!client||document.body.dataset.authState!=='authenticated'||document.body.dataset.guestPreview==='true')throw new Error('Sign in to your customer account before earning Dash points.');
 const {data,error}=await client.functions.invoke('customer-dash-rewards',{method:'POST',body:{action,...payload}});
 if(error)throw error;if(data?.error)throw new Error(data.error);return data;
}
async function refreshDailyCounter(counterNode){
 try{const result=await invoke('ad_reward_daily_status');setStatus(counterNode,`${result.used_today} of 3 ads used today · ${result.remaining_today} remaining · ${result.points_earned_today} Game Boost Points earned from ads`);return result;}catch(error){setStatus(counterNode,'Daily ad count will appear after you sign in and reconnect.');return null;}
}
async function verifyReward(sessionId,statusNode,button,counterNode){
 const deadline=Date.now()+45000;
 while(Date.now()<deadline){
  const result=await invoke('check_ad_reward',{session_id:sessionId});
  if(result.credited){setStatus(statusNode,'Verified! 300 Game Boost Points have been added to your gameplay balance.');button.disabled=false;button.textContent='Watch another ad · 300 Game Boost Points';document.dispatchEvent(new CustomEvent('swifthaul:refresh-dash-rewards'));await refreshDailyCounter(counterNode);return true;}
  if(result.status==='expired'||result.status==='rejected')throw new Error('The reward could not be verified. No points were added.');
  await new Promise(resolve=>setTimeout(resolve,2000));
 }
 setStatus(statusNode,'Your ad finished. Google is still confirming the reward; check Dash Rewards again shortly.');
 button.disabled=false;button.textContent='Check reward status';button.dataset.sessionId=sessionId;return false;
}
async function watchReward(button,statusNode,counterNode){
 if(active)return;active=true;button.disabled=true;
 try{
  setStatus(statusNode,'Checking ad consent and preparing a rewarded video…');await initializeAds();
  let sessionId=null;
  if(!TEST_BUILD){const session=await invoke('start_ad_reward');sessionId=session.session_id||session.ad_reward_session_id;setStatus(counterNode,`${Number(session.used_today||0)+1} of 3 ads used today · ${Math.max(0,2-Number(session.used_today||0))} remaining after this ad is verified`);if(!sessionId)throw new Error('The reward session could not be created. Please try again.');}
  try{
   await AdMob.prepareRewardVideoAd({adId:TEST_BUILD?GOOGLE_TEST_REWARDED_UNIT:PRODUCTION_REWARDED_UNIT,isTesting:TEST_BUILD,immersiveMode:true,...(sessionId?{ssv:{customData:sessionId}}:{})});
   const reward=await AdMob.showRewardVideoAd();if(!reward)throw new Error('The ad did not return a completed reward.');
   if(TEST_BUILD){setStatus(statusNode,'Test ad completed successfully. Preview builds do not credit points; production ads award 300 Game Boost Points after Google verifies the callback.');button.textContent='Watch test ad again';button.disabled=false;}
   else{setStatus(statusNode,'Ad completed. Waiting for Google’s secure reward verification…');await verifyReward(sessionId,statusNode,button,counterNode);}
  }catch(error){
   if(sessionId)await invoke('cancel_ad_reward',{session_id:sessionId}).catch(()=>{});
   const message=String(error?.code||error?.message||error);
   setStatus(statusNode,message.includes('REWARDED_AD_CANCELLED')?'Ad closed before completion. No points were awarded, and the daily ad slot has been released.':'Ad unavailable: '+message+'. Your Dash game remains playable.');
   await refreshDailyCounter(counterNode);
   button.disabled=false;
  }
 }catch(error){setStatus(statusNode,error?.message||'Rewarded ads are temporarily unavailable.');button.disabled=false;}
 finally{active=false;}
}
async function showDashBanner(){
 if(!nativeAndroid()||bannerDismissed||bannerShown||document.body.dataset.dashGameActive==='true')return;
 try{
  await initializeAds();
  if(!bannerListener)bannerListener=await AdMob.addListener(BannerAdPluginEvents.SizeChanged,size=>{bannerHeight=Number(size?.height||0);if(bannerClose)bannerClose.style.bottom=(bannerHeight+6)+'px';});
  await AdMob.showBanner({adId:TEST_BUILD?GOOGLE_TEST_BANNER_UNIT:PRODUCTION_BANNER_UNIT,adSize:BannerAdSize.ADAPTIVE_BANNER,position:BannerAdPosition.BOTTOM_CENTER,margin:0,isTesting:TEST_BUILD});
  bannerShown=true;
  if(!bannerClose){
   bannerClose=document.createElement('button');bannerClose.type='button';bannerClose.textContent='×';bannerClose.setAttribute('aria-label','Close banner ad');bannerClose.title='Close banner ad';
   bannerClose.style.cssText='position:fixed;z-index:10040;right:8px;bottom:70px;width:30px;height:30px;border:1px solid #7b8794;border-radius:50%;background:#202a35;color:#fff;font-size:22px;line-height:1;box-shadow:0 2px 8px #0008';
   bannerClose.addEventListener('click',async()=>{bannerDismissed=true;bannerShown=false;await AdMob.removeBanner().catch(()=>{});bannerClose?.remove();bannerClose=null;});
   document.body.append(bannerClose);
  }
 }catch(error){setStatus(document.querySelector('[data-ad-reward-counter]'),'Banner ad unavailable. Driver Dash remains playable.');}
}
async function hideDashBanner(){
 if(!nativeAndroid())return;
 if(bannerShown)await AdMob.hideBanner().catch(()=>{});
 if(bannerClose)bannerClose.hidden=true;
}
async function resumeDashBanner(){
 if(!nativeAndroid()||bannerDismissed||document.body.dataset.dashGameActive==='true')return;
 if(bannerShown){await AdMob.resumeBanner().catch(()=>{});if(bannerClose)bannerClose.hidden=false;return;}
 await showDashBanner();
}
function observeDashBanner(){
 document.addEventListener('swifthaul:dash-game-state',event=>{
  const playing=event.detail?.active===true,visible=event.detail?.visible===true;document.body.dataset.dashGameActive=String(playing);
  if(playing||!visible)void hideDashBanner();else void resumeDashBanner();
 });
}
function mountRewardButton(panel){
 if(!nativeAndroid()||panel.querySelector('[data-admob-reward-button]'))return;
 const section=document.createElement('section');section.className='driver-dash-ad-reward';
 section.style.cssText='margin:14px 0;padding:14px;border:1px solid rgba(192,192,192,.28);border-radius:16px;background:linear-gradient(135deg,rgba(192,192,192,.12),rgba(255,255,255,.035));display:grid;gap:8px';
 const title=document.createElement('strong');title.textContent=TEST_BUILD?'Try a rewarded ad (preview)':'Earn extra Dash points';
 const copy=document.createElement('p');copy.textContent=TEST_BUILD?'Preview test ad · No points are credited in test builds.':'Watch a complete rewarded video to earn 300 Game Boost Points for gameplay assistance. Maximum 3 ads per day (900 Game Boost Points).';copy.style.cssText='margin:0;font-size:.88rem;opacity:.82';
 const button=document.createElement('button');button.type='button';button.dataset.admobRewardButton='true';button.textContent=TEST_BUILD?'Watch test ad':'Watch ad · Earn 300 Game Boost Points';button.style.cssText='border:0;border-radius:12px;padding:12px 16px;font-weight:800;background:linear-gradient(135deg,#d9dde2,#9ba3ad);color:#111;cursor:pointer';
 const counter=panel.querySelector('[data-ad-reward-counter]')||document.createElement('p');counter.setAttribute('data-ad-reward-counter','');counter.setAttribute('aria-live','polite');counter.style.cssText='margin:0;font-size:.82rem;font-weight:700;opacity:.9';
 const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.style.cssText='margin:0;font-size:.82rem;opacity:.85';
 button.addEventListener('click',()=>{if(button.dataset.sessionId){const id=button.dataset.sessionId;button.dataset.sessionId='';button.disabled=true;verifyReward(id,status,button,counter).catch(error=>{setStatus(status,error?.message||'Unable to check reward status.');button.disabled=false;});return;}watchReward(button,status,counter);});
 section.append(title,copy,button,status);const history=panel.querySelector('[data-reward-history]');if(!panel.contains(counter)){if(history)history.insertAdjacentElement('afterend',counter);else panel.append(counter);}counter.insertAdjacentElement('afterend',section);refreshDailyCounter(counter);
}
function observeRewards(){observeDashBanner();const observer=new MutationObserver(()=>{const panel=document.querySelector('[data-dash-rewards]');if(panel)mountRewardButton(panel);});observer.observe(document.body,{childList:true,subtree:true});const panel=document.querySelector('[data-dash-rewards]');if(panel)mountRewardButton(panel);}
if(nativeAndroid()){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',observeRewards,{once:true});else observeRewards();}
