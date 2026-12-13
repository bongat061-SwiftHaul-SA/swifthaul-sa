(() => {
  if (window.swiftHaulTermsModalInstalled) return;
  window.swiftHaulTermsModalInstalled = true;

  const style = document.createElement('style');
  style.textContent = `
    .swift-terms-dialog{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:#0b111a;color:#eef2f7;box-shadow:none;overflow:hidden}
    .swift-terms-dialog::backdrop{background:#03070d}
    .swift-terms-dialog[open]{display:flex;flex-direction:column}
    .swift-terms-dialog-head{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:calc(12px + env(safe-area-inset-top)) 18px 12px;background:#111a26;border-bottom:1px solid #344152}
    .swift-terms-dialog-head strong{font-size:14px;letter-spacing:.04em}
    .swift-terms-dialog-close{width:42px;height:42px;flex:0 0 42px;border:1px solid #758294;border-radius:50%;background:#202b39;color:#fff;font-size:28px;line-height:1;cursor:pointer}
    .swift-terms-dialog-content{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:12px 20px 28px;background:#0c1521!important;color:#eef3f8!important;scrollbar-color:#718096 #142132}
    .swift-terms-dialog-content .terms-page{max-width:920px;margin:0 auto;padding:14px 4px 36px;color:#eef3f8!important;background:#0c1521!important}
    .swift-terms-dialog-content .terms-page *{color:#e6edf5!important}
    .swift-terms-dialog-content .terms-page h1,.swift-terms-dialog-content .terms-page h2,.swift-terms-dialog-content .terms-page h3,.swift-terms-dialog-content .terms-page strong{color:#fff!important}
    .swift-terms-dialog-content .terms-page a{color:#9ce8f5!important;text-decoration:underline!important}
    .swift-terms-dialog-content .terms-page .panel{background:#172536!important;border:1px solid #52647a!important;border-radius:14px!important;padding:16px!important}
    .swift-terms-dialog-content .terms-page table,.swift-terms-dialog-content .terms-page th,.swift-terms-dialog-content .terms-page td{background:#142132!important;color:#e6edf5!important;border-color:#42546a!important}
    .swift-terms-dialog-content p,.swift-terms-dialog-content li{line-height:1.72}
    .swift-terms-dialog-content table{width:100%;border-collapse:collapse}
    .swift-terms-dialog-content th,.swift-terms-dialog-content td{padding:9px;border-bottom:1px solid #344152;text-align:left}
    .swift-terms-dialog-foot{flex:0 0 auto;padding:12px 18px calc(12px + env(safe-area-inset-bottom));background:#111a26;border-top:1px solid #46566a;box-shadow:0 -12px 30px #0005}
    .swift-terms-dialog-foot .swift-eula-progress{margin:0;color:#c5d0dd;font-size:13px}
    .swift-terms-dialog-foot label{display:flex;align-items:flex-start;gap:12px;margin:0;color:#fff;font-size:14px;line-height:1.5;font-weight:600}
    .swift-terms-dialog-foot input{width:22px;height:22px;flex:0 0 22px;margin:1px 0 0;accent-color:#c3cedb}
    .swift-terms-dialog-foot .swift-eula-accepted{margin:7px 0 0 34px;color:#a9d9c0;font-size:12px}
    @media(min-width:760px){.swift-terms-dialog-content{padding-left:40px;padding-right:40px}.swift-terms-dialog-head,.swift-terms-dialog-foot{padding-left:32px;padding-right:32px}}
  `;
  document.head.append(style);

  const dialog = document.createElement('dialog');
  dialog.className = 'swift-terms-dialog';
  dialog.setAttribute('aria-label','SwiftHaul End User License Agreement and platform terms');
  dialog.innerHTML = '<div class="swift-terms-dialog-head"><strong data-eula-heading>SWIFTHAUL//SA · AGREEMENT</strong><button type="button" class="swift-terms-dialog-close" aria-label="Close agreement">×</button></div><div class="swift-terms-dialog-content" aria-live="polite"><p>Loading agreement…</p></div><div class="swift-terms-dialog-foot" hidden><p class="swift-eula-progress" data-eula-progress>Read the agreement to the end to unlock acceptance.</p><label data-eula-label hidden><input type="checkbox" data-eula-checkbox disabled><span>I have read and agree to this SwiftHaul End User License Agreement and the applicable platform terms.</span></label><p class="swift-eula-accepted" data-eula-accepted hidden>Acceptance recorded for this registration.</p></div>';
  document.body.append(dialog);

  const content = dialog.querySelector('.swift-terms-dialog-content');
  const foot = dialog.querySelector('.swift-terms-dialog-foot');
  const progress = dialog.querySelector('[data-eula-progress]');
  const footerLabel = dialog.querySelector('[data-eula-label]');
  const footerCheckbox = dialog.querySelector('[data-eula-checkbox]');
  const acceptedNote = dialog.querySelector('[data-eula-accepted]');
  const sourceCheckbox = () => document.querySelector('#terms-acceptance input[name="acceptTerms"]');
  let loadedUrl = '';
  let activeSignupAcceptance = false;
  let readyToAccept = false;

  const close = () => dialog.close();
  dialog.querySelector('.swift-terms-dialog-close').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && dialog.open) close(); });

  function updateReadState() {
    const atEnd = content.scrollTop + content.clientHeight >= content.scrollHeight - 8;
    if (!atEnd || !activeSignupAcceptance) return;
    readyToAccept = true;
    progress.hidden = true;
    footerLabel.hidden = false;
    footerCheckbox.disabled = false;
    const original = sourceCheckbox();
    footerCheckbox.checked = Boolean(original?.checked);
    acceptedNote.hidden = !footerCheckbox.checked;
  }

  footerCheckbox.addEventListener('change', () => {
    if (!readyToAccept || !activeSignupAcceptance) {
      footerCheckbox.checked = false;
      return;
    }
    const original = sourceCheckbox();
    if (!original) return;
    original.disabled = false;
    original.checked = footerCheckbox.checked;
    if (footerCheckbox.checked) original.dataset.eulaAcceptedAt = new Date().toISOString();
    else delete original.dataset.eulaAcceptedAt;
    original.dispatchEvent(new Event('change', { bubbles: true }));
    acceptedNote.hidden = !footerCheckbox.checked;
    progress.hidden = footerCheckbox.checked;
    progress.textContent = footerCheckbox.checked
      ? 'Agreement accepted. Close this document to continue registration.'
      : 'You may accept after reviewing the full agreement.';
    progress.hidden = footerCheckbox.checked;
  });

  content.addEventListener('scroll', updateReadState, { passive: true });

  document.addEventListener('click', async event => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    let url;
    try { url = new URL(link.href, location.href); } catch { return; }
    if (url.origin !== location.origin || !url.pathname.toLowerCase().endsWith('/terms.html')) return;
    event.preventDefault();

    activeSignupAcceptance = Boolean(link.closest('#terms-acceptance'));
    readyToAccept = false;
    const app = document.body.dataset.app === 'driver' ? 'DRIVER' : 'CUSTOMER';
    dialog.querySelector('[data-eula-heading]').textContent = 'SWIFTHAUL//SA · ' + app + ' EULA & TERMS';
    foot.hidden = !activeSignupAcceptance;
    footerLabel.hidden = true;
    acceptedNote.hidden = true;
    progress.hidden = false;
    progress.textContent = 'Read the agreement to the end to unlock acceptance.';
    footerCheckbox.checked = Boolean(sourceCheckbox()?.checked);
    footerCheckbox.disabled = true;
    dialog.showModal();
    content.innerHTML = '<p>Loading agreement…</p>';

    try {
      const key = url.pathname;
      if (key !== loadedUrl) {
        const response = await fetch(url.href.split('#')[0], { credentials: 'same-origin' });
        if (!response.ok) throw new Error('The agreement could not be loaded (HTTP ' + response.status + ').');
        const html = await response.text();
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const main = parsed.querySelector('main.terms-page, .terms-page, main');
        if (!main) throw new Error('The agreement content was not found.');
        content.replaceChildren(document.importNode(main, true));
        loadedUrl = key;
      }
      requestAnimationFrame(() => {
        if (url.hash) {
          const target = content.querySelector(decodeURIComponent(url.hash));
          target?.scrollIntoView({ block: 'start' });
        } else content.scrollTop = 0;
        if (content.scrollHeight <= content.clientHeight + 8) updateReadState();
      });
    } catch (error) {
      content.textContent = error.message || 'Unable to load the agreement. Please try again.';
    }
  });
})();