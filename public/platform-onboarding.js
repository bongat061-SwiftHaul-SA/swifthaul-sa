(() => {
  'use strict';
  const script = document.currentScript;
  const platform = script?.dataset.platform;
  if (!['customer', 'driver'].includes(platform)) return;

  const tours = {
    customer: [
      { page: 'Home', title: 'Your Customer home', body: 'Your home page is the starting point for your SwiftHaul account. Use the main booking action to arrange a delivery and the navigation to reach the rest of your pages.' },
      { page: 'Book', title: 'Book a delivery', body: 'Choose your pickup and drop-off, describe what you are sending, select a vehicle and review the mapped quote before submitting your booking.' },
      { page: 'Orders', title: 'Your bookings', body: 'See your current and previous bookings, open an order to review its details and follow its latest delivery and payment status.' },
      { page: 'Track', title: 'Track a delivery', body: 'Open a booking to follow its planned route and view the driver’s live location when the driver has shared it.' },
      { page: 'Wallet', title: 'Wallet and referrals', body: 'Review wallet activity, eligible rewards and your personal referral code. Referral credits are applied only after the programme’s qualifying conditions are met.' },
      { page: 'Account', title: 'Manage your account', body: 'Update your profile picture, contact details and sign-in security settings for your Customer account.' },
      { page: 'Help & support', title: 'Get help when you need it', body: 'Use Help & support to contact SwiftHaul if you need assistance with a booking, payment or account.' }
    ],
    driver: [
      { page: 'Home', title: 'Your Driver home', body: 'Your dashboard brings together your delivery overview, account status and the main actions you need before heading out.' },
      { page: 'Dispatches', title: 'Manage delivery offers', body: 'Open Dispatches to review assigned work and respond to eligible delivery offers. Follow the required accept and pickup steps shown for each delivery.' },
      { page: 'History', title: 'Review past deliveries', body: 'Use History to look back at completed and previous deliveries and check their recorded details.' },
      { page: 'Availability', title: 'Choose when you are available', body: 'Go Online when you are ready to receive eligible offers. Going Offline stops new offers. Only approved drivers can receive delivery offers.' },
      { page: 'Earnings', title: 'Follow your earnings', body: 'Review your recorded delivery earnings and current earnings balance. Customer cash collected for SwiftHaul is tracked separately.' },
      { page: 'Payouts', title: 'Manage payout requests', body: 'Check your available payout balance, review payout history and submit a bank payout request for eligible cleared earnings.' },
      { page: 'Cash & deposits', title: 'Record cash correctly', body: 'Record customer cash received, keep the signed receipt and submit deposit proof so Company Admin can reconcile the funds.' },
      { page: 'Premium & rewards', title: 'Explore membership and rewards', body: 'Review Premium membership, eligibility information and driver reward activity. Benefits apply only under the published programme rules.' },
      { page: 'Insurance claims', title: 'Know where to find claims', body: 'If an eligible incident occurs during a covered assigned route, use Insurance claims to review requirements and submit supporting information.' },
      { page: 'Account', title: 'Manage your Driver account', body: 'Check your profile and verification status, update account details and contact dispatch if you need assistance.' }
    ]
  };

  const steps = tours[platform];
  const keyFor = user => 'swifthaul:' + platform + ':tour-complete:' + String(user?.id || user?.email || 'account');
  let activeTour = null;
  let sessionSeen = false;

  function alreadyCompleted(key) {
    try { return localStorage.getItem(key) === '1'; } catch { return sessionSeen; }
  }
  function markCompleted(key) {
    sessionSeen = true;
    try { localStorage.setItem(key, '1'); } catch { /* Keep this session from reopening the tour. */ }
  }

  function start(user) {
    if (!user || document.body.dataset.guestPreview === 'true') return;
    const key = keyFor(user);
    if (alreadyCompleted(key) || activeTour) return;
    const workspace = document.getElementById('workspace');
    if (!workspace || workspace.hidden) return;

    let index = 0;
    const overlay = document.createElement('div');
    overlay.className = 'sh-onboarding-backdrop';
    overlay.innerHTML = `
      <section class="sh-onboarding-dialog" role="dialog" aria-modal="true" aria-labelledby="sh-onboarding-title" aria-describedby="sh-onboarding-body">
        <div class="sh-onboarding-top"><span class="sh-onboarding-brand">SWIFTHAUL <b>SA</b></span><span class="sh-onboarding-count"></span></div>
        <p class="sh-onboarding-eyebrow">YOUR PLATFORM GUIDE</p>
        <p class="sh-onboarding-page"></p>
        <h2 id="sh-onboarding-title"></h2>
        <p id="sh-onboarding-body" class="sh-onboarding-body"></p>
        <div class="sh-onboarding-progress" aria-hidden="true"></div>
        <div class="sh-onboarding-actions">
          <button type="button" class="sh-onboarding-skip">Skip tour</button>
          <div class="sh-onboarding-next-actions">
            <button type="button" class="sh-onboarding-back">Back</button>
            <button type="button" class="sh-onboarding-next">Next</button>
          </div>
        </div>
      </section>`;
    document.body.append(overlay);
    const count = overlay.querySelector('.sh-onboarding-count');
    const page = overlay.querySelector('.sh-onboarding-page');
    const title = overlay.querySelector('#sh-onboarding-title');
    const body = overlay.querySelector('#sh-onboarding-body');
    const progress = overlay.querySelector('.sh-onboarding-progress');
    const back = overlay.querySelector('.sh-onboarding-back');
    const next = overlay.querySelector('.sh-onboarding-next');
    const skip = overlay.querySelector('.sh-onboarding-skip');

    function close() {
      markCompleted(key);
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      activeTour = null;
    }
    function render() {
      const step = steps[index];
      count.textContent = (index + 1) + ' of ' + steps.length;
      page.textContent = step.page;
      title.textContent = step.title;
      body.textContent = step.body;
      back.disabled = index === 0;
      next.textContent = index === steps.length - 1 ? 'Finish' : 'Next';
      progress.replaceChildren(...steps.map((_, i) => {
        const dot = document.createElement('span');
        dot.className = 'sh-onboarding-dot' + (i === index ? ' is-current' : i < index ? ' is-done' : '');
        return dot;
      }));
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'ArrowRight' && index < steps.length - 1) { index += 1; render(); next.focus(); }
      if (event.key === 'ArrowLeft' && index > 0) { index -= 1; render(); back.focus(); }
    }
    back.addEventListener('click', () => { if (index > 0) { index -= 1; render(); } });
    next.addEventListener('click', () => { if (index < steps.length - 1) { index += 1; render(); } else close(); });
    skip.addEventListener('click', close);
    document.addEventListener('keydown', onKeyDown);
    activeTour = overlay;
    render();
    next.focus();
  }

  // The auth module may restore an existing session before this deferred script runs.
  // Both apps expose the signed-in user globally and dispatch account-ready for later sign-ins.
  document.addEventListener('account-ready', event => start(event.detail));
  if (window.swiftHaulCurrentUser) start(window.swiftHaulCurrentUser);
})();
