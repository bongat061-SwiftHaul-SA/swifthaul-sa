(() => {
  const selector = '#terms-acceptance a[href], #privacy-acceptance a[href]';
  let dialog;

  function closeDialog() {
    if (dialog?.open) dialog.close();
  }

  function openDialog(url, title) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'privacy-policy-modal';
      dialog.setAttribute('aria-labelledby', 'privacy-policy-modal-title');
      dialog.innerHTML = `
        <div class="privacy-policy-modal__panel">
          <header class="privacy-policy-modal__header">
            <div>
              <p class="privacy-policy-modal__eyebrow">SWIFTHAUL SA · LEGAL</p>
              <h2 id="privacy-policy-modal-title"></h2>
            </div>
            <button type="button" class="privacy-policy-modal__close" aria-label="Close legal document">×</button>
          </header>
          <iframe class="privacy-policy-modal__frame" title="SwiftHaul SA legal document" loading="lazy"></iframe>
        </div>`;
      document.body.append(dialog);
      dialog.querySelector('.privacy-policy-modal__close').addEventListener('click', closeDialog);
      dialog.addEventListener('click', event => {
        if (event.target === dialog) closeDialog();
      });
      dialog.addEventListener('close', () => {
        const frame = dialog.querySelector('iframe');
        if (frame) frame.src = 'about:blank';
      });
    }
    dialog.querySelector('#privacy-policy-modal-title').textContent = title;
    const frame = dialog.querySelector('iframe');
    frame.title = `SwiftHaul SA ${title}`;
    if (frame.src !== url) frame.src = url;
    if (!dialog.open) dialog.showModal();
  }

  document.addEventListener('click', event => {
    const link = event.target.closest(selector);
    if (!link) return;
    event.preventDefault();
    const label = link.textContent.trim().toLowerCase();
    const title = label.includes('terms') ? 'Terms and Conditions' : 'Privacy Policy';
    openDialog(link.href, title);
  });
})();
