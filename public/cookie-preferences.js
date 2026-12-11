/* SwiftHaul Cookie Preferences. Opens only from the footer link; never shows a consent banner. */
(() => {
  const STORAGE_KEY = 'swifthaul-cookie-preferences-v1';
  const defaults = { necessary: true, functional: false, analytics: false, marketing: false };
  const readPreferences = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved && typeof saved === 'object'
        ? { ...defaults, ...saved, necessary: true }
        : { ...defaults };
    } catch (_) { return { ...defaults }; }
  };
  const savePreferences = (value) => {
    const preferences = { ...defaults, ...value, necessary: true };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)); } catch (_) {}
    return preferences;
  };
  const dialog = document.createElement('dialog');
  dialog.id = 'swifthaul-cookie-preferences';
  dialog.setAttribute('aria-labelledby', 'swifthaul-cookie-title');
  dialog.innerHTML = `
    <div class="cookie-dialog-head">
      <div><h2 id="swifthaul-cookie-title">Cookie Preferences</h2>
      <p>Choose which optional cookies and similar browser storage SwiftHaul may use. Necessary storage is always active so the website and apps can work securely.</p></div>
      <button class="cookie-dialog-close" type="button" data-cookie-action="close" aria-label="Close Cookie Preferences">Close</button>
    </div>
    <div class="cookie-options">
      <div class="cookie-option"><div class="cookie-option-copy"><strong>Necessary</strong><small>Required for core functions, security and account sessions.</small></div><span class="cookie-required">Always active</span></div>
      <label class="cookie-option"><span class="cookie-option-copy"><strong>Functional</strong><small>Remember optional choices and improve convenience.</small></span><input type="checkbox" data-cookie-choice="functional"></label>
      <label class="cookie-option"><span class="cookie-option-copy"><strong>Analytics</strong><small>Help us understand how the website and apps are used.</small></span><input type="checkbox" data-cookie-choice="analytics"></label>
      <label class="cookie-option"><span class="cookie-option-copy"><strong>Marketing</strong><small>Support advertising or marketing measurement.</small></span><input type="checkbox" data-cookie-choice="marketing"></label>
    </div>
    <div class="cookie-dialog-actions">
      <button type="button" data-cookie-action="reject">Reject optional</button>
      <button type="button" data-cookie-action="accept">Accept all</button>
      <button type="button" data-cookie-action="save">Save preferences</button>
    </div>`;
  document.addEventListener('DOMContentLoaded', () => {
    document.body.appendChild(dialog);
    const apply = (value) => {
      const saved = savePreferences(value);
      dialog.querySelectorAll('[data-cookie-choice]').forEach((input) => {
        input.checked = Boolean(saved[input.dataset.cookieChoice]);
      });
      dialog.close();
    };
    const populate = () => {
      const current = readPreferences();
      dialog.querySelectorAll('[data-cookie-choice]').forEach((input) => {
        input.checked = Boolean(current[input.dataset.cookieChoice]);
      });
    };
    document.querySelectorAll('[data-cookie-settings]').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        populate();
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      });
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.querySelector('[data-cookie-action="close"]').addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-cookie-action="reject"]').addEventListener('click', () => apply(defaults));
    dialog.querySelector('[data-cookie-action="accept"]').addEventListener('click', () => apply({ functional: true, analytics: true, marketing: true }));
    dialog.querySelector('[data-cookie-action="save"]').addEventListener('click', () => {
      const selected = {};
      dialog.querySelectorAll('[data-cookie-choice]').forEach((input) => { selected[input.dataset.cookieChoice] = input.checked; });
      apply(selected);
    });
  });
})();
