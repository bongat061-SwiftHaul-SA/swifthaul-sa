(() => {
  const body = document.body;
  if (body.dataset.app !== 'customer') return;

  // Normalize the legacy direct-file URL to the Customer app directory URL.
  if (/\/customer\.html$/i.test(location.pathname)) {
    const canonical = new URL('./', location.href);
    canonical.search = location.search;
    canonical.hash = location.hash;
    history.replaceState(history.state, '', canonical.pathname + canonical.search + canonical.hash);
  }
  const workspace = document.getElementById('workspace');
  const root = workspace?.querySelector('main.page');
  if (!root) return;
  const nav = root.querySelector('.section-links');
  const grid = root.querySelector('.workspace-grid');
  const bookingColumn = root.querySelector('#new-delivery');
  const activityColumn = root.querySelector('#bookings')?.parentElement;
  const wallet = root.querySelector('#wallet');
  const account = root.querySelector('#settings');
  const heading = root.querySelector('.page-heading h1');
  const description = root.querySelector('.page-heading .subtle');
  const navCurrent = nav?.closest('.workspace-navigation')?.querySelector('[data-nav-current]');
  if (!nav || !grid || !bookingColumn || !activityColumn) return;

  nav.innerHTML = '';
  const navItems = [
    ['book','Book'],['activity','Activity'],['tracking','Track delivery'],
    ['wallet','Wallet'],['account','Account']
  ];
  navItems.forEach(([key,label]) => {
    const link = document.createElement('a');
    link.href = '?page=' + key;
    link.dataset.page = key;
    link.textContent = label;
    nav.append(link);
  });
  const helpLink = document.createElement('a');
  helpLink.href = '?page=help';
  helpLink.dataset.page = 'help';
  helpLink.textContent = 'Help & support';
  nav.append(helpLink);
  const aiSupportLink = document.createElement('button');
  aiSupportLink.type = 'button';
  aiSupportLink.className = 'customer-workspace-ai-support';
  aiSupportLink.textContent = 'AI Chat Support';
  aiSupportLink.addEventListener('click', () => {
    if (window.SwiftHaulCustomerSupport) window.SwiftHaulCustomerSupport.open();
  });
  nav.append(aiSupportLink);
  const home = document.createElement('section');
  home.className = 'customer-home';
  home.id = 'customer-home';
  home.innerHTML = '<div class="customer-home-intro"><span class="customer-kicker">YOUR CUSTOMER SPACE</span><h2>What can we move for you?</h2><p>Book a pickup, then follow your delivery from one simple place.</p><a class="customer-book-cta" data-page="book" href="?page=book"><span><small>READY WHEN YOU ARE</small><strong>Book a delivery</strong></span><b aria-hidden="true">→</b></a></div>';
  grid.before(home);
  const profileWelcome = document.createElement('div');
  profileWelcome.className = 'customer-profile-welcome';
  profileWelcome.innerHTML = '<img class="customer-profile-avatar" alt="" hidden><span class="customer-profile-fallback" aria-hidden="true">◎</span><span class="customer-profile-copy"><small>WELCOME BACK</small><strong data-customer-welcome-name>Your SwiftHaul account</strong></span>';
  home.prepend(profileWelcome);
  function applyCustomerProfile(user = {}) {
    const name = String(user.name || user.full_name || user.email || 'Customer').trim();
    profileWelcome.querySelector('[data-customer-welcome-name]').textContent = name.split(/\\s+/)[0] || 'Customer';
    const photo = user.photo_url || user.avatar_url || user.profile_photo_url || '';
    const avatar = profileWelcome.querySelector('.customer-profile-avatar');
    const fallback = profileWelcome.querySelector('.customer-profile-fallback');
    if (photo) { avatar.src = photo; avatar.hidden = false; fallback.hidden = true; }
    else { avatar.removeAttribute('src'); avatar.hidden = true; fallback.hidden = false; }
  }
  document.addEventListener('account-ready', event => applyCustomerProfile(event.detail || {}));
  document.addEventListener('customer-profile-updated', event => applyCustomerProfile(event.detail || {}));
  const trackingIntro = document.createElement('section');
  trackingIntro.className = 'customer-tracking-intro';
  trackingIntro.innerHTML = '<h2>Track your delivery</h2><p>Choose <strong>Track Delivery</strong> to open the mapped route, or <strong>Track driver live</strong> when the driver has enabled location sharing. Live location refreshes while tracking is active.</p>';
  grid.before(trackingIntro);

  const ordersContainer = root.querySelector('#ordersContainer');
  const orderPicker = document.createElement('section');
  orderPicker.className = 'customer-order-picker';
  const pickerLabel = document.createElement('label');
  pickerLabel.textContent = 'Choose a booking';
  const picker = document.createElement('select');
  picker.setAttribute('aria-label','Choose a booking');
  const pickerHint = document.createElement('p');
  pickerHint.className = 'subtle';
  orderPicker.append(pickerLabel,picker,pickerHint);
  activityColumn.insertBefore(orderPicker,activityColumn.firstChild);
  const noTrackable = document.createElement('p');
  noTrackable.className = 'customer-no-trackable';
  noTrackable.textContent = 'Live tracking becomes available after your driver accepts the delivery.';
  noTrackable.hidden = true;
  activityColumn.append(noTrackable);
  const requestedWaybill = new URLSearchParams(location.search).get('waybill') || '';
  let selectedWaybill = requestedWaybill;
  let pendingWaybill = requestedWaybill;
  function syncOrderPicker() {
    if (!ordersContainer) return;
    const all = [...ordersContainer.querySelectorAll(':scope > .order')];
    const trackingOrders = all.filter(card => ['accepted','picked_up','in_transit'].includes(card.dataset.deliveryStatus));
    const page = body.dataset.customerPage;
    const choices = page === 'tracking' ? trackingOrders : all;
    const requestedCard = pendingWaybill && choices.find(card => card.dataset.waybill === pendingWaybill);
    if (requestedCard) { selectedWaybill = pendingWaybill; pendingWaybill = ''; }
    else if (!pendingWaybill && !choices.some(card => card.dataset.waybill === selectedWaybill)) selectedWaybill = choices[0]?.dataset.waybill || '';
    picker.replaceChildren();
    choices.forEach((card,index) => {
      const option = document.createElement('option');
      option.value = card.dataset.waybill;
      const status = card.querySelector('.status')?.textContent?.trim() || 'Booking';
      option.textContent = (index+1)+'. '+card.dataset.waybill+' · '+status;
      picker.append(option);
    });
    picker.value = selectedWaybill;
    pickerLabel.textContent = page === 'tracking' ? 'Choose delivery to track' : 'Choose a booking';
    pickerHint.textContent = choices.length > 1 ? 'Select a booking to view it. Only one is shown at a time.' : page === 'tracking' ? 'Only accepted deliveries with live-tracking eligibility appear here.' : 'Your selected booking is shown below.';
    orderPicker.hidden = !['activity','tracking'].includes(page) || choices.length === 0;
    noTrackable.hidden = page !== 'tracking' || trackingOrders.length > 0;
    all.forEach(card => {
      const selected = choices.includes(card) && card.dataset.waybill === selectedWaybill;
      card.hidden = !selected;
      card.classList.toggle('is-tracking-view',page === 'tracking' && selected);
    });
  }
  picker.addEventListener('change', () => { pendingWaybill = ''; selectedWaybill = picker.value; syncOrderPicker(); });
  window.addEventListener('swifthaul:open-booking', event => {
    const waybill = String(event.detail?.waybill || '');
    if (!waybill) return;
    selectedWaybill = waybill;
    pendingWaybill = waybill;
    render('activity', true);
    const params = new URLSearchParams(location.search);
    params.set('waybill', waybill);
    history.replaceState({page:'activity',waybill},'',location.pathname+'?'+params.toString());
    syncOrderPicker();
    const card = [...(ordersContainer?.querySelectorAll(':scope > .order') || [])].find(item => item.dataset.waybill === waybill);
    if (card) card.scrollIntoView({behavior:'smooth',block:'start'});
  });
  if (ordersContainer) new MutationObserver(syncOrderPicker).observe(ordersContainer,{childList:true});

  const helpSection = document.createElement('section');
  helpSection.className = 'panel customer-help-page';
  helpSection.id = 'customer-help-page';
  helpSection.hidden = true;
  helpSection.innerHTML = '<p class="eyebrow">CUSTOMER SUPPORT</p><h2>How can we help?</h2><p class="subtle">Quick guidance for using your SwiftHaul customer account.</p><div class="customer-help-topics"><article><h3>Bookings &amp; delivery</h3><p>Create a booking from Book. View confirmations, payment requests and delivery progress under Orders.</p></article><article><h3>Track a delivery</h3><p>Open Track to view eligible deliveries and available driver location updates.</p></article><article><h3>Payments &amp; wallet</h3><p>Use Wallet to review available balances, rewards and wallet activity. Online card checkout is handled securely by Paystack when requested.</p></article><article><h3>Account &amp; profile</h3><p>Open Account to update your customer contact and delivery details and review account settings.</p></article><article><h3>Dash Rewards</h3><p>Open Driver Dash from your customer workspace to play and view eligible game rewards. Ad-earned points are separate from cash and delivery payments.</p></article></div><div class="customer-help-contact"><h3>Still need help?</h3><p>Contact SwiftHaul support on WhatsApp. You can also open AI Chat Support from the navigation menu.</p><a class="customer-book-cta" href="https://wa.me/27615083880" target="_blank" rel="noopener noreferrer"><span><small>HUMAN SUPPORT</small><strong>Chat with SwiftHaul support</strong></span><b aria-hidden="true">↗</b></a></div>';
  root.append(helpSection);

  const pages = {
    home: { title: 'Welcome to SwiftHaul.', description: 'Your deliveries, payments and account — all in one place.', current: 'Home' },
    book: { title: 'Book a delivery.', description: 'Set your pickup and destination, review the route and confirm your delivery.', current: 'Book' },
    activity: { title: 'Your bookings.', description: 'Choose one booking to view its details, payment and delivery progress.', current: 'Orders' },
    tracking: { title: 'Track a delivery.', description: 'Follow the planned route and check live driver location when it is shared.', current: 'Tracking' },
    wallet: { title: 'Your wallet.', description: 'Check refund balances, rewards, withdrawals and pay-later activity.', current: 'Wallet' },
    account: { title: 'Your account.', description: 'Manage your profile, picture, sign-in details, PIN and preferences.', current: 'Account' },
    help: { title: 'Help & support.', description: 'Find answers and contact SwiftHaul support.', current: 'Help' }
  };
  const bottomNav = document.createElement('nav');
  bottomNav.className = 'customer-bottom-nav';
  bottomNav.setAttribute('aria-label','Customer navigation');
  const bottomItems = [
    ['home','Home','⌂'],['book','Book','＋'],['activity','Orders','↗'],
    ['tracking','Track','⌖'],['wallet','Wallet','R'],['account','Account','◎']
  ];
  bottomItems.forEach(([key,label,icon]) => {
    const link = document.createElement('a');
    const params = new URLSearchParams(location.search);
    params.set('page',key);
    link.href = location.pathname + '?' + params.toString();
    link.className = 'customer-bottom-nav-link';
    link.dataset.navPage = key;
    link.dataset.page = key;
    link.innerHTML = '<span aria-hidden="true">'+icon+'</span><small>'+label+'</small>';
    bottomNav.append(link);
  });
  root.append(bottomNav);
  function render(key, updateUrl) {
    const selected = pages[key] ? key : 'home';
    const page = pages[selected];
    home.hidden = selected !== 'home';
    bookingColumn.hidden = selected !== 'book';
    activityColumn.hidden = !['activity','tracking'].includes(selected);
    syncOrderPicker();
    trackingIntro.hidden = selected !== 'tracking';
    grid.hidden = !['book','activity','tracking','wallet','account'].includes(selected);
    wallet.hidden = selected !== 'wallet';
    if (account) account.hidden = selected !== 'account';
    helpSection.hidden = selected !== 'help';
    if (heading) heading.textContent = page.title;
    if (description) description.textContent = page.description;
    if (navCurrent) navCurrent.textContent = page.current;
    bottomNav.querySelectorAll('a[data-nav-page]').forEach(link => {
      const active = link.dataset.navPage === selected;
      link.classList.toggle('is-active',active);
      if(active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    });
    nav.querySelectorAll('a[data-page]').forEach(link => {
      const active = link.dataset.page === selected;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    });
    body.dataset.customerPage = selected;
    syncOrderPicker();
    document.title = 'SwiftHaul SA · Customer · ' + page.current;
    if (updateUrl) {
      const params = new URLSearchParams(location.search);
      params.set('page', selected);
      if (selected !== 'activity' && selected !== 'tracking') params.delete('waybill');
      history.pushState({ page:selected }, '', location.pathname + '?' + params.toString());
    }
    window.scrollTo({ top:0, behavior:'instant' });
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-page]');
    if (!link || link.target === '_blank' || event.defaultPrevented) return;
    const destination = new URL(link.href, location.href);
    if (destination.origin !== location.origin) return;
    event.preventDefault();
    render(link.dataset.page || 'home', true);
  });
  window.addEventListener('popstate', () => render(new URLSearchParams(location.search).get('page') || 'home', false));
  render(new URLSearchParams(location.search).get('page') || 'home', false);
})();