(() => {
  if (window.swiftHaulTermsModalInstalled) return;
  window.swiftHaulTermsModalInstalled = true;
  const style = document.createElement('style');
  style.textContent = `
    .swift-terms-dialog{width:min(920px,calc(100vw - 24px));max-width:none;max-height:min(88dvh,900px);padding:0;border:1px solid #657181;border-radius:18px;background:#0b111a;color:#eef2f7;box-shadow:0 24px 90px #000b}
    .swift-terms-dialog::backdrop{background:#03070dcc;backdrop-filter:blur(5px)}
    .swift-terms-dialog-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px;background:#111a26;border-bottom:1px solid #344152}
    .swift-terms-dialog-head strong{font-size:14px;letter-spacing:.02em}
    .swift-terms-dialog-close{width:40px;height:40px;flex:0 0 40px;border:1px solid #758294;border-radius:50%;background:#202b39;color:#fff;font-size:28px;line-height:1;cursor:pointer}
    .swift-terms-dialog-content{max-height:calc(min(88dvh,900px) - 68px);overflow:auto;padding:10px 18px 24px}
    .swift-terms-dialog-content{background:#0c1521!important;color:#eef3f8!important}
    .swift-terms-dialog-content .terms-page{max-width:100%;margin:0 auto;padding:14px 4px 28px;color:#eef3f8!important;background:#0c1521!important}
    .swift-terms-dialog-content .terms-page *{color:#e6edf5!important}
    .swift-terms-dialog-content .terms-page h1,.swift-terms-dialog-content .terms-page h2,.swift-terms-dialog-content .terms-page h3,.swift-terms-dialog-content .terms-page strong{color:#fff!important}
    .swift-terms-dialog-content .terms-page a{color:#9ce8f5!important;text-decoration:underline!important}
    .swift-terms-dialog-content .terms-page .panel{background:#172536!important;border:1px solid #52647a!important;border-radius:14px!important;padding:16px!important}
    .swift-terms-dialog-content .terms-page table,.swift-terms-dialog-content .terms-page th,.swift-terms-dialog-content .terms-page td{background:#142132!important;color:#e6edf5!important;border-color:#42546a!important}
    .swift-terms-dialog-content h1,.swift-terms-dialog-content h2,.swift-terms-dialog-content h3{color:#fff}
    .swift-terms-dialog-content p,.swift-terms-dialog-content li{line-height:1.7}
    .swift-terms-dialog-content a{color:#dce7f3}
    .swift-terms-dialog-content table{width:100%;border-collapse:collapse}
    .swift-terms-dialog-content th,.swift-terms-dialog-content td{padding:9px;border-bottom:1px solid #344152;text-align:left}
    @media(max-width:560px){.swift-terms-dialog{width:calc(100vw - 12px);max-height:92dvh;border-radius:14px}.swift-terms-dialog-content{max-height:calc(92dvh - 68px);padding:8px 12px 20px}.swift-terms-dialog-head{padding:10px 12px}}
  `;
  document.head.append(style);
  const dialog = document.createElement('dialog');
  dialog.className = 'swift-terms-dialog';
  dialog.setAttribute('aria-label','SwiftHaul terms and conditions');
  dialog.innerHTML = '<div class="swift-terms-dialog-head"><strong>SWIFTHAUL//SA · TERMS & CONDITIONS</strong><button type="button" class="swift-terms-dialog-close" aria-label="Close terms and conditions">×</button></div><div class="swift-terms-dialog-content" aria-live="polite"><p>Loading terms and conditions…</p></div>';
  document.body.append(dialog);
  const content = dialog.querySelector('.swift-terms-dialog-content');
  const close = () => dialog.close();
  dialog.querySelector('.swift-terms-dialog-close').addEventListener('click',close);
  dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&dialog.open)close();});
  let loadedUrl = '';
  document.addEventListener('click',async event=>{
    const link=event.target.closest('a[href]');
    if(!link)return;
    let url;
    try{url=new URL(link.href,location.href);}catch{return;}
    if(url.origin!==location.origin||!/(^|\/)terms\.html$/i.test(url.pathname))return;
    event.preventDefault();
    const hash=url.hash;
    dialog.showModal();
    content.innerHTML='<p>Loading terms and conditions…</p>';
    try{
      const key=url.pathname;
      if(key!==loadedUrl){
        const response=await fetch(url.href.split('#')[0],{credentials:'same-origin'});
        if(!response.ok)throw new Error('Terms could not be loaded (HTTP '+response.status+').');
        const html=await response.text();
        const parsed=new DOMParser().parseFromString(html,'text/html');
        const main=parsed.querySelector('main.terms-page, .terms-page, main');
        if(!main)throw new Error('The terms content was not found.');
        content.replaceChildren(document.importNode(main,true));
        loadedUrl=key;
      }
      requestAnimationFrame(()=>{
        if(hash){const target=content.querySelector(decodeURIComponent(hash));target?.scrollIntoView({block:'start'});}
        else content.scrollTop=0;
      });
    }catch(error){content.textContent=error.message||'Unable to load the terms and conditions. Please try again.';}
  });
})();