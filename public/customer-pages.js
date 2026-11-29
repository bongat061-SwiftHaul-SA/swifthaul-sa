(() => {
  const body = document.body;
  if (body.dataset.app !== 'customer') return;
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
  if (body.dataset.portal !== 'true') {
    const footer = document.querySelector('#workspace .footer');
    if (footer && !footer.querySelector('.app-website-link')) {
      const link = document.createElement('a');
      link.className = 'app-website-link';
      link.href = '../customer-portal/';
      link.textContent = 'Open Customer Website Platform';
      footer.append(link);
    }
  }

  nav.closest('details')?.setAttribute('open','');
  nav.innerHTML = body.dataset.portal === 'true'
    ? '<a href="?page=home" data-page="home">Home</a><a href="?page=book" data-page="book">Book</a><a href="?page=activity" data-page="activity">Deliveries</a><a href="?page=tracking" data-page="tracking">Tracking</a><a href="?page=wallet" data-page="wallet">Payments &amp; wallet</a><a href="?page=account" data-page="account">Account</a><a href="https://wa.me/27615083880" target="_blank" rel="noopener noreferrer">Help</a>'
    : '<a href="?page=home" data-page="home">Home</a><a href="?page=book" data-page="book">Book</a><a href="?page=activity" data-page="activity">Deliveries</a><a href="?page=tracking" data-page="tracking">Tracking</a>';

  const home = document.createElement('section');
  home.className = 'customer-home';
  home.id = 'customer-home';
  home.innerHTML = '<div class="customer-home-intro"><div class="customer-home-copy"><span class="customer-kicker">SWIFTHAUL SA · FAST. RELIABLE. EVERYWHERE.</span><h2>Move What<br><em>Matters.</em></h2><p>Fast, reliable delivery across South Africa.</p></div><a class="customer-book-cta" href="?page=book" data-page="book"><span><small>READY WHEN YOU ARE</small><strong>▣ &nbsp; Book a Delivery</strong></span><b aria-hidden="true">→</b></a></div><div class="customer-home-actions" aria-label="Customer shortcuts"><a href="?page=tracking" data-page="tracking"><span class="customer-action-icon">⌖</span><strong>Track Delivery</strong></a><a href="?page=activity" data-page="activity"><span class="customer-action-icon">▦</span><strong>My Bookings</strong></a><a href="https://wa.me/27615083880" target="_blank" rel="noopener noreferrer"><span class="customer-action-icon">☏</span><strong>Support</strong></a><a href="?page=wallet" data-page="wallet"><span class="customer-action-icon">▤</span><strong>Payments</strong></a></div><section class="customer-active-tracking"><div class="customer-active-tracking-top"><span class="customer-kicker">LIVE TRACKING</span><a href="?page=tracking" data-page="tracking">View All →</a></div><div class="customer-live-card"><span class="customer-van-thumb">▰</span><div><strong>Track your active delivery</strong><p>Driver location and arrival estimate appear when a delivery is assigned and location sharing is active.</p></div><span class="customer-track-arrow">→</span></div></section>';;
  if (body.dataset.portal !== 'true') home.innerHTML = home.innerHTML.replace('href="?page=wallet" data-page="wallet"', 'href="../customer-portal/?page=wallet"');
  grid.before(home);
  const trackingIntro = document.createElement('section');
  trackingIntro.className = 'customer-tracking-intro';
  trackingIntro.innerHTML = '<h2>Track your delivery</h2><p>Choose <strong>Track Delivery</strong> to open the mapped route, or <strong>Track driver live</strong> when the driver has enabled location sharing. Live location refreshes while tracking is active.</p>';
  grid.before(trackingIntro);


  // Customer booking list: compact search and status filters, isolated from booking logic.
  const bookingSection = root.querySelector('#bookings');
  const ordersContainer = root.querySelector('#ordersContainer');
  if (bookingSection && ordersContainer && !bookingSection.querySelector('.booking-list-tools')) {
    const tools = document.createElement('section');
    tools.className = 'booking-list-tools';
    tools.setAttribute('aria-label', 'Find and filter your bookings');
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'booking-search';
    search.placeholder = 'Search by booking number, address or vehicle';
    search.setAttribute('aria-label', 'Search bookings');
    const filters = document.createElement('div');
    filters.className = 'booking-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter bookings by status');
    const count = document.createElement('p');
    count.className = 'booking-count';
    count.setAttribute('aria-live', 'polite');
    const noMatch = document.createElement('p');
    noMatch.className = 'booking-filter-empty';
    noMatch.textContent = 'No bookings match this search or filter.';
    noMatch.hidden = true;
    let activeFilter = 'all';
    const labels = [['all','All'],['pending','Pending'],['active','Active'],['completed','Completed'],['cancelled','Cancelled']];
    const buttons = new Map();
    labels.forEach(([key,label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'booking-filter';
      button.textContent = label;
      button.dataset.filter = key;
      button.setAttribute('aria-pressed', String(key === activeFilter));
      button.addEventListener('click', () => {
        activeFilter = key;
        buttons.forEach((item,itemKey) => item.setAttribute('aria-pressed', String(itemKey === activeFilter)));
        applyBookingFilters();
      });
      buttons.set(key,button);
      filters.append(button);
    });
    tools.append(search,filters,count);
    bookingSection.querySelector('#legacy-import')?.after(tools);
    ordersContainer.after(noMatch);
    function category(card) {
      const raw = String(card.dataset.deliveryStatus || '').toLowerCase().replaceAll(' ','_');
      const label = String(card.querySelector('.status')?.textContent || '').toLowerCase();
      if (/refund|cancel|failed/.test(raw) || /refund/.test(label)) return 'cancelled';
      if (/complete|delivered/.test(raw) || /completed/.test(label)) return 'completed';
      if (/accept|pickup|picked|progress|transit|deliver|en_route/.test(raw)) return 'active';
      if (/assign|pending|new|unassigned|awaiting/.test(raw) || /assigned|unassigned/.test(label)) return 'pending';
      return 'pending';
    }
    function applyBookingFilters() {
      const cards = [...ordersContainer.querySelectorAll('.order')];
      const query = search.value.trim().toLowerCase();
      let visible = 0;
      cards.forEach(card => {
        const matchesStatus = activeFilter === 'all' || category(card) === activeFilter;
        const matchesQuery = !query || (card.textContent || '').toLowerCase().includes(query) || String(card.dataset.waybill || '').toLowerCase().includes(query);
        const show = matchesStatus && matchesQuery;
        card.hidden = !show;
        if (show) visible++;
      });
      count.textContent = cards.length ? 'Showing ' + visible + ' of ' + cards.length + ' bookings' : 'Your bookings';
      noMatch.hidden = !cards.length || visible > 0;
    }
    search.addEventListener('input',applyBookingFilters);
    const observer = new MutationObserver(applyBookingFilters);
    observer.observe(ordersContainer,{childList:true,subtree:true});
    applyBookingFilters();
  }

  const pages = {
    home: { title: 'Welcome to SwiftHaul.', description: 'Your deliveries, payments and account — all in one place.', current: 'Home' },
    book: { title: 'Book a delivery.', description: 'Set your pickup and destination, review the route and confirm your delivery.', current: 'Book' },
    activity: { title: 'Your deliveries.', description: 'Review bookings, delivery progress, invoices and payment actions.', current: 'Deliveries' },
    tracking: { title: 'Track a delivery.', description: 'Follow the planned route and check live driver location when it is shared.', current: 'Tracking' },
    wallet: { title: 'Your wallet.', description: 'Check refund balances, rewards, withdrawals and pay-later activity.', current: 'Wallet' },
    account: { title: 'Your account.', description: 'Manage your profile, picture, sign-in details, PIN and preferences.', current: 'Account' }
  };
  function render(key, updateUrl) {
    const allowedPages = body.dataset.portal === 'true' ? Object.keys(pages) : ['home','book','activity','tracking'];
    const selected = allowedPages.includes(key) ? key : 'home';
    const page = pages[selected];
    home.hidden = selected !== 'home';
    bookingColumn.hidden = selected !== 'book';
    activityColumn.hidden = !['activity','tracking'].includes(selected);
    trackingIntro.hidden = selected !== 'tracking';
    grid.hidden = !['book','activity','tracking'].includes(selected);
    wallet.hidden = selected !== 'wallet';
    if (account) account.hidden = selected !== 'account';
    if (heading) heading.textContent = page.title;
    if (description) description.textContent = page.description;
    if (navCurrent) navCurrent.textContent = page.current;
    nav.querySelectorAll('a[data-page]').forEach(link => {
      const active = link.dataset.page === selected;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    });
    body.dataset.customerPage = selected;
    document.title = 'SwiftHaul SA · Customer · ' + page.current;
    if (updateUrl) {
      const params = new URLSearchParams(location.search);
      params.set('page', selected);
      history.pushState({ page:selected }, '', location.pathname + '?' + params.toString());
    }
    window.scrollTo({ top:0, behavior:'instant' });
  }
  root.addEventListener('click', event => {
    const link = event.target.closest('a[data-page]');
    if (!link || !root.contains(link)) return;
    event.preventDefault();
    render(link.dataset.page || 'home', true);
  });
  window.addEventListener('popstate', () => render(new URLSearchParams(location.search).get('page') || 'home', false));
  render(new URLSearchParams(location.search).get('page') || 'home', false);
})();