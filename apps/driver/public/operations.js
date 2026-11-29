const app = document.body.dataset.app;
if (app === 'driver' || app === 'company') {
  const panel = document.getElementById('dispatches');
  const historyList = () => document.getElementById('driver-delivery-history-list');
  const heading = panel.querySelector('h2');
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  const refresh = document.createElement('button');
  refresh.type = 'button';
  refresh.textContent = 'Refresh deliveries';
  const offerPanel = document.createElement('section');
  offerPanel.className = 'driver-stacked-offers';
  offerPanel.setAttribute('aria-label', 'Incoming delivery offers');
  const scorePanel = document.createElement('section');
  scorePanel.className = 'driver-performance-card';
  scorePanel.setAttribute('aria-label', 'Driver performance and ratings');
  const itineraryPanel = document.createElement('section');
  itineraryPanel.className = 'driver-itinerary-panel';
  const list = document.createElement('div');
  list.className = 'operations-list';
  panel.replaceChildren(heading, refresh, message, scorePanel, offerPanel, itineraryPanel, list);

  let active = false;
  let requestNumber = 0;
  let offerCountdowns = [];
  const activeTrackingCleanups = new Set();
  const money = value => 'R' + Number(value || 0).toFixed(2);
  const statusLabel = value => ({
    pending: 'Awaiting dispatch', assigned: 'Assigned', accepted: 'Accepted',
    picked_up: 'Picked up', in_transit: 'In transit', delivered: 'Delivered',
    failed: 'Failed delivery', cancelled: 'Cancelled'
  }[value] || value || 'Unknown');

  async function invoke(method, body) {
    const client = window.swiftHaulSupabase;
    if (!client) throw new Error('Secure account connection is unavailable. Reload the page.');
    const { data, error } = await client.functions.invoke('dispatch-operations', {
      method,
      ...(body ? { body } : {})
    });
    if (error) throw new Error(data?.error || error.message || 'Dispatch request failed.');
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function loadIncomingOffers(currentOrders = []) {
    if (app !== 'driver') return;
    for (const timer of offerCountdowns) clearInterval(timer);
    offerCountdowns = [];
    offerPanel.replaceChildren();
    try {
      const client = window.swiftHaulSupabase;
      const { data, error } = await client.functions.invoke('dispatch-offers', { method: 'GET' });
      if (error || data?.error) throw new Error(data?.error || error?.message || 'Unable to load offers.');
      const offers = data?.offers || [];
      if (!offers.length) return;
      const heading = document.createElement('h3');
      heading.textContent = 'Incoming delivery requests';
      offerPanel.append(heading);
      const currentNet = currentOrders.filter(o => !['delivered','failed','cancelled'].includes(o.status)).reduce((sum,o)=>sum+Number(o.price||0)*0.75,0);
      for (const offer of offers) {
        const booking = Array.isArray(offer.customer_bookings) ? offer.customer_bookings[0] : offer.customer_bookings || {};
        const card = document.createElement('article');
        card.className = 'order driver-offer-card';
        const title = document.createElement('h4');
        title.textContent = offer.add_on_order ? 'Add-On Order' : 'New delivery request';
        const payout = document.createElement('p');
        payout.className = 'driver-offer-payout';
        payout.textContent = (offer.add_on_order ? 'Add-On Order · ' : 'Net payout · ') + money(offer.net_payout_zar);
        const route = document.createElement('p');
        route.textContent = (booking.pickup || 'Pickup') + ' → ' + (booking.dropoff || 'Drop-off');
        if (booking.load?.customer_description) { const items=document.createElement('p'); items.className='driver-offer-items'; items.textContent='Items: '+booking.load.customer_description; card.append(items); }
        else if (booking.load?.chargeable > 0) { const items=document.createElement('p'); items.className='driver-offer-items'; items.textContent='Estimated load: '+Number(booking.load.chargeable).toFixed(1)+' kg'; card.append(items); }
        const actions = document.createElement('div');
        actions.className = 'driver-offer-actions';
        const countdown = document.createElement('small');
        countdown.className = 'driver-offer-countdown';
        const updateCountdown = () => {
          const remaining = Math.max(0, Math.ceil((new Date(offer.expires_at).getTime() - Date.now()) / 1000));
          countdown.textContent = remaining ? 'Offer expires in ' + remaining + 's' : 'Offer expired';
          if (!remaining) {
            for (const button of actions.querySelectorAll('button')) button.disabled = true;
          }
        };
        updateCountdown();
        const timer = setInterval(updateCountdown, 250);
        offerCountdowns.push(timer);
        const detail = document.createElement('p');
        detail.textContent = offer.add_on_order
          ? (offer.extra_detour_km == null ? 'Matches your active route corridor' : '+' + Number(offer.extra_detour_km).toFixed(1) + ' km estimated detour') + ' · Combined route net ' + money(currentNet + Number(offer.net_payout_zar || 0))
          : (Number(offer.distance_meters || 0) / 1000).toFixed(1) + ' km pickup distance';
        for (const [label,response] of [['Accept','accept'],['Decline','decline']]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.addEventListener('click', async () => {
            button.disabled = true;
            try {
              const result = await client.functions.invoke('dispatch-offers', { body: { action: 'respond_offer', offer_id: offer.id, response } });
              if (result.error || result.data?.error) throw new Error(result.data?.error || result.error?.message || 'Unable to respond to offer.');
              await load();
            } catch (error) {
              message.textContent = error.message || 'Unable to respond to offer.';
              button.disabled = false;
            }
          });
          actions.append(button);
        }
        card.append(title,payout,route,countdown,detail,actions);
        offerPanel.append(card);
      }
    } catch (error) {
      const note = document.createElement('p');
      note.textContent = error.message || 'Incoming offers are temporarily unavailable.';
      offerPanel.append(note);
    }
  }

  async function renderItinerary(routeStops = [], orders = [], driverProfile = {}) {
    if (app !== 'driver') return;
    const activeOrders = orders.filter(o => ['assigned','accepted','picked_up','in_transit'].includes(o.status));
    const capacity = /motor/i.test(driverProfile.vehicle_type || '') ? 2 : /bakkie|van|panel/i.test(driverProfile.vehicle_type || '') ? 3 : /truck|ton/i.test(driverProfile.vehicle_type || '') ? 4 : 2;
    const section = document.createElement('section');
    section.className = 'driver-multi-itinerary';
    const header = document.createElement('div');
    header.className = 'driver-itinerary-header';
    const title = document.createElement('h3');
    title.textContent = 'Multi-Stop Active Itinerary';
    const counter = document.createElement('span');
    counter.className = 'driver-active-order-counter';
    counter.textContent = activeOrders.length + ' / ' + capacity + ' Active Deliveries';
    header.append(title,counter);
    const preference = document.createElement('label');
    preference.className = 'driver-stacked-preference';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = driverProfile.allow_stacked_orders !== false;
    toggle.addEventListener('change',async()=>{
      toggle.disabled=true;
      try{
        const client=window.swiftHaulSupabase;
        const {data,error}=await client.functions.invoke('dispatch-offers',{body:{action:'set_stacked_orders',enabled:toggle.checked}});
        if(error||data?.error)throw new Error(data?.error||error?.message||'Unable to update stacked delivery preference.');
        message.textContent=toggle.checked?'Add-on delivery offers enabled.':'Add-on delivery offers paused.';
      }catch(error){toggle.checked=!toggle.checked;message.textContent=error.message||'Unable to update preference.';}
      finally{toggle.disabled=false;}
    });
    preference.append(toggle,document.createTextNode(' Allow stacked delivery offers'));
    const stopList = document.createElement('ol');
    stopList.className = 'driver-itinerary-stops';
    const visibleStops = routeStops;
    if(!visibleStops.length){
      const empty=document.createElement('li');
      empty.textContent='Your next pickup and drop-off stops will appear here.';
      stopList.append(empty);
    } else {
      visibleStops.forEach((stop,index)=>{
        const item=document.createElement('li');
        item.className='driver-itinerary-stop';
        const meta=document.createElement('strong');
        meta.textContent='Stop '+(index+1)+' of '+visibleStops.length+' · '+String(stop.stop_type||'').toUpperCase();
        const address=document.createElement('span');
        address.textContent=stop.address||'Address confirmed on delivery';
        const ref=document.createElement('small');
        ref.textContent='Order '+String(stop.order_id||'').slice(0,10)+' · '+(stop.status==='completed'?'Completed':stop.status==='arrived'?'Arrived':'Upcoming');
        item.append(meta,address,ref);
        const open=document.createElement('button');
        open.type='button';
        open.textContent='Open delivery';
        open.addEventListener('click',()=>{
          const target=[...list.querySelectorAll('[data-waybill]')].find(card=>card.dataset.waybill===stop.order_id);
          target?.scrollIntoView({behavior:'smooth',block:'center'});
        });
        item.append(open);
        stopList.append(item);
      });
    }
    section.append(header,preference,stopList);
    itineraryPanel.replaceChildren(section);
  }

  async function load() {
    if (!active || document.body.dataset.guestPreview === 'true') return;
    const current = ++requestNumber;
    message.textContent = 'Loading deliveries…';
    try {
      const data = await invoke('GET');
      if (current !== requestNumber) return;
      for (const cleanup of activeTrackingCleanups) cleanup();
      activeTrackingCleanups.clear();
      list.replaceChildren();
      historyList()?.replaceChildren();
      if (app === 'driver') {
        const earnings = data.earningsSummary || { earned: 0, adjustments: 0, total: 0 };
        let earningsPanel = document.getElementById('driver-live-earnings-ledger');
        if (!earningsPanel) {
          earningsPanel = document.createElement('section');
          earningsPanel.id = 'driver-live-earnings-ledger';
          earningsPanel.className = 'driver-earnings-ledger panel';
          panel.insertBefore(earningsPanel, list);
        }
        earningsPanel.replaceChildren();
        const earningsTitle = document.createElement('h3'); earningsTitle.textContent = 'Earnings from completed deliveries';
        const earningsTotal = document.createElement('p'); earningsTotal.className = 'driver-earnings-total';
        earningsTotal.textContent = money(Number(earnings.earned || 0) / 100) + ' earned · 75% driver share';
        const earningsHint = document.createElement('p'); earningsHint.className = 'subtle';
        earningsHint.textContent = 'Only paid deliveries with verified recipient PIN and completed settlement appear here. Pending or failed deliveries are excluded. Payout requests are shown separately.';
        const ledgerList = document.createElement('div'); ledgerList.className = 'driver-earnings-entries';
        const entries = data.earningsLedger || [];
        if (!entries.length) {
          const empty = document.createElement('p'); empty.textContent = 'No settled delivery earnings yet. Earnings are credited after delivery completion, payment and recipient PIN verification.'; ledgerList.append(empty);
        } else {
          for (const entry of entries) {
            const row = document.createElement('article'); row.className = 'driver-earnings-entry';
            const title = document.createElement('strong'); title.textContent = entry.description || 'Earnings ledger entry';
            const detail = document.createElement('span'); detail.textContent = (entry.waybill ? 'Waybill ' + entry.waybill + ' · ' : '') + (entry.created_at ? new Date(entry.created_at).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' }) : '');
            const amount = document.createElement('b'); amount.textContent = money(Number(entry.amount_cents || 0) / 100);
            row.append(title, detail, amount); ledgerList.append(row);
          }
        }
        earningsPanel.append(earningsTitle, earningsTotal, earningsHint, ledgerList);
      }
      if(app==='driver'){
        const score=data.driverProfile||{};
        scorePanel.replaceChildren();
        const title=document.createElement('h3');title.textContent='Performance & Ratings';
        const main=document.createElement('div');main.className='driver-score-main';
        const value=document.createElement('strong');value.textContent=String(score.performance_score??100)+'/100';
        const tier=document.createElement('span');tier.className='driver-score-tier tier-'+(score.performance_tier||'gold');tier.textContent=String(score.performance_tier||'gold').replace('_',' ').toUpperCase();
        main.append(value,tier);
        const metrics=document.createElement('p');metrics.textContent='★ '+Number(score.average_rating??5).toFixed(2)+' average · '+Number(score.total_ratings||0)+' ratings · '+Number(score.on_time_percentage??100).toFixed(1)+'% on time · '+Number(score.completion_percentage??100).toFixed(1)+'% completion';
        const tips=document.createElement('p');tips.className='driver-score-tips';tips.textContent=Number(score.average_rating??5)<4.5?'Tip: communicate clearly, protect parcels and confirm delivery details with the recipient.':Number(score.on_time_percentage??100)<95?'Tip: plan pickup routes early and update customers if delayed.':Number(score.completion_percentage??100)<95?'Tip: accept only deliveries you can complete and report issues promptly.':'Great work. Keep punctual pickups, careful handling and verified proof of delivery.';
        const breakdown=document.createElement('p');breakdown.className='driver-score-breakdown';const dist=data.ratingBreakdown||{};breakdown.textContent='Recent star ratings · '+[1,2,3,4,5].map(n=>n+'★ '+Number(dist[String(n)]||0)).join('  ·  ');
        scorePanel.append(title,main,metrics,breakdown,tips);
      }
      if (app === 'driver' && data.driverProfile?.verification_status !== 'approved') {
        const notice = document.createElement('p');
        notice.textContent = 'Your driver application is awaiting verification. Dispatch access will be enabled after approval.';
        list.append(notice);
      }
      await loadIncomingOffers(data.orders || []);
      if (app === 'driver') await renderItinerary(data.routeStops || [], data.orders || [], data.driverProfile || {});
      if (!data.orders?.length) {
        const empty = document.createElement('p');
        empty.textContent = 'No deliveries are currently assigned to this account.';
        list.append(empty);

        // Keep the parcel-style map visible even before the first dispatch is assigned.
        if (app === 'driver') {
          const preview = document.createElement('section');
          preview.className = 'driver-tracking';
          const head = document.createElement('div');
          head.className = 'tracking-head';
          const heading = document.createElement('h4');
          heading.textContent = 'Live delivery map';
          const state = document.createElement('span');
          state.className = 'tracking-state';
          state.textContent = 'Awaiting assignment';
          head.append(heading, state);

          const stage = document.createElement('div');
          stage.className = 'tracking-map-stage';
          const mapElement = document.createElement('div');
          mapElement.className = 'driver-tracking-map';
          mapElement.setAttribute('role', 'region');
          mapElement.setAttribute('aria-label', 'Driver location map preview');
          const tools = document.createElement('div');
          tools.className = 'tracking-map-tools';
          const recenter = document.createElement('button');
          recenter.type = 'button';
          recenter.className = 'tracking-map-tool';
          recenter.textContent = '◎  Recenter';
          tools.append(recenter);
          stage.append(mapElement, tools);

          const sheet = document.createElement('div');
          sheet.className = 'tracking-trip-sheet';
          const etaRow = document.createElement('div');
          etaRow.className = 'tracking-eta-row';
          const eta = document.createElement('div');
          eta.className = 'tracking-eta';
          const etaValue = document.createElement('strong');
          etaValue.textContent = '—';
          const etaLabel = document.createElement('span');
          etaLabel.textContent = 'Estimated arrival';
          eta.append(etaValue, etaLabel);
          const distance = document.createElement('div');
          distance.className = 'tracking-distance';
          const distanceValue = document.createElement('strong');
          distanceValue.textContent = 'No active route';
          const distanceLabel = document.createElement('span');
          distanceLabel.textContent = 'Route appears when a delivery is assigned';
          distance.append(distanceValue, distanceLabel);
          etaRow.append(eta, distance);

          const actions = document.createElement('div');
          actions.className = 'tracking-actions';
          const start = document.createElement('button');
          start.type = 'button';
          start.className = 'primary';
          start.textContent = 'Show my location';
          const stop = document.createElement('button');
          stop.type = 'button';
          stop.textContent = 'Stop';
          stop.disabled = true;
          actions.append(start, stop);
          const note = document.createElement('p');
          note.className = 'tracking-note';
          note.textContent = 'Your map is ready. Once dispatch assigns a delivery, its pickup, destination, route and ETA will appear here. Location stays on this device in this preview.';
          const updated = document.createElement('small');
          updated.className = 'tracking-updated';
          updated.textContent = 'Your location is off.';
          sheet.append(etaRow, actions, note, updated);
          preview.append(head, sheet, stage);
          list.append(preview);

          let previewMap = null, marker = null, ring = null, watch = null, lastPoint = null, lastPosition = null, mapsApi = null;
          const showPosition = position => {
            lastPosition = position;
            const {latitude,longitude,accuracy}=position.coords; lastPoint=[latitude,longitude];
            if(previewMap&&mapsApi){
              const point={lat:latitude,lng:longitude};
              if(!marker)marker=new mapsApi.Marker({map:previewMap,position:point,title:'Your current position',icon:{path:mapsApi.SymbolPath.CIRCLE,scale:10,fillColor:'#176b52',fillOpacity:1,strokeColor:'#fff',strokeWeight:4}});
              else marker.setPosition(point);
              if(!ring)ring=new mapsApi.Circle({map:previewMap,center:point,radius:Math.max(10,accuracy||10),strokeColor:'#176b52',strokeOpacity:.7,strokeWeight:1,fillColor:'#176b52',fillOpacity:.10,clickable:false});
              else{ring.setCenter(point);ring.setRadius(Math.max(10,accuracy||10));}
              previewMap.panTo(point);previewMap.setZoom(15);
            }
            state.textContent='● GPS active';
            updated.textContent='Updated '+new Date(position.timestamp).toLocaleTimeString('en-ZA')+' · accuracy ±'+Math.round(accuracy||0)+' m';
          };
          if(window.SwiftHaulGoogleMaps){
            window.SwiftHaulGoogleMaps.load().then(maps=>{
              if(!mapElement.isConnected)return;mapsApi=maps;
              previewMap=new maps.Map(mapElement,{center:{lat:-29,lng:25},zoom:5,mapTypeControl:false,streetViewControl:false,fullscreenControl:false,zoomControl:true,gestureHandling:'greedy',backgroundColor:'#111720'});
              maps.event.addListener(previewMap,'tilesloaded',()=>{mapElement.dataset.googleMapReady='true';if(lastPosition)showPosition(lastPosition);});
            }).catch(error=>{mapElement.textContent=error.message;});
          } else mapElement.textContent='Google Maps configuration unavailable.';
          start.addEventListener('click', () => {
            if (!navigator.geolocation) {
              updated.textContent = 'This browser does not support device location.';
              return;
            }
            if (watch !== null) return;
            state.textContent = 'Getting GPS fix…';
            start.disabled = true;
            navigator.geolocation.getCurrentPosition(position => {
              showPosition(position);
              watch = navigator.geolocation.watchPosition(showPosition, error => {
                state.textContent = 'GPS signal interrupted';
                updated.textContent = error.code === 1 ? 'Location permission denied. Enable it in browser settings.' : 'Could not refresh GPS. Check device location services.';
                start.disabled = false;
                stop.disabled = true;
                if (watch !== null) navigator.geolocation.clearWatch(watch);
                watch = null;
              }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
              stop.disabled = false;
            }, error => {
              state.textContent = 'GPS permission needed';
              updated.textContent = error.code === 1 ? 'Allow location access to show your position.' : 'Could not get a GPS fix. Check device location services.';
              start.disabled = false;
            }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
          });
          stop.addEventListener('click', () => {
            if (watch !== null) navigator.geolocation.clearWatch(watch);
            watch = null;
            state.textContent = 'Tracking paused';
            updated.textContent = 'Location updates have stopped on this device.';
            start.disabled = false;
            stop.disabled = true;
          });
          recenter.addEventListener('click', () => {
            if (previewMap && lastPoint) { previewMap.panTo({lat:lastPoint[0],lng:lastPoint[1]}); previewMap.setZoom(16); }
            else if (previewMap) { previewMap.panTo({lat:-29,lng:25}); previewMap.setZoom(5); }
          });
          const cleanupPreview = () => {
            if (watch !== null && navigator.geolocation) navigator.geolocation.clearWatch(watch);
            watch = null;
            if (previewMap && mapsApi) mapsApi.event.clearInstanceListeners(previewMap); if(marker)marker.setMap(null); if(ring)ring.setMap(null); previewMap = null;
            activeTrackingCleanups.delete(cleanupPreview);
          };
          activeTrackingCleanups.add(cleanupPreview);
        }
      }
      for (const order of data.orders || []) render(order);
      document.dispatchEvent(new CustomEvent('dispatches-rendered', { detail: { orders: data.orders || [] } }));
      if (app === 'driver' && historyList() && !historyList().children.length) { const empty=document.createElement('p'); empty.textContent='No completed, failed or cancelled deliveries yet.'; historyList().append(empty); }
      if (app === 'driver' && !list.children.length) { const empty=document.createElement('p'); empty.textContent='No active deliveries are assigned right now.'; list.append(empty); }
      message.textContent = '';
    } catch (error) {
      if (current === requestNumber) message.textContent = error.message || 'Unable to load deliveries.';
    }
  }

  async function action(body, button) {
    const current = requestNumber;
    button.disabled = true;
    try {
      await invoke('POST', body);
      if (current !== requestNumber) return;
      await load();
      message.textContent = 'Delivery updated.';
    } catch (error) {
      if (current === requestNumber) message.textContent = error.message || 'Unable to update delivery.';
    } finally {
      button.disabled = false;
    }
  }

  function makeButton(parent, label, body) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => action(body, button));
    parent.append(button);
    return button;
  }

  function render(order) {
    const card = document.createElement('article');
    card.className = 'order';
  card.dataset.deliveryStatus = order.status || '';
    card.dataset.waybill = order.waybill;
    card.dataset.trackingCode = order.tracking_code || '';
    const title = document.createElement('h3');
    title.className = 'driver-parcel-waybill';
    title.textContent = order.waybill;
    const route = document.createElement('div');
    route.className = 'driver-parcel-route';
    const pickupRow = document.createElement('div');
    pickupRow.className = 'driver-parcel-stop';
    const pickupDot = document.createElement('span');
    pickupDot.className = 'driver-parcel-dot pickup';
    const pickupText = document.createElement('span');
    pickupText.textContent = order.pickup || 'Pickup address unavailable';
    pickupRow.append(pickupDot, pickupText);
    const dropoffRow = document.createElement('div');
    dropoffRow.className = 'driver-parcel-stop';
    const dropoffDot = document.createElement('span');
    dropoffDot.className = 'driver-parcel-dot dropoff';
    const dropoffText = document.createElement('span');
    dropoffText.textContent = order.dropoff || 'Drop-off address unavailable';
    dropoffRow.append(dropoffDot, dropoffText);
    route.append(pickupRow, dropoffRow);
    const summary = document.createElement('p');
    summary.textContent = [String(order.vehicle || '').toUpperCase(), 'Driver fare ' + money(order.price), order.payment_method === 'cash' && !order.paid_at ? 'Cash to collect ' + money(order.customer_total_cents == null ? order.price : Number(order.customer_total_cents) / 100) : ''].filter(Boolean).join(' · ');
    if (app === 'driver') {
      const details = document.createElement('details');
      details.className = 'driver-delivery-details';
      const detailsLabel = document.createElement('summary');
      detailsLabel.textContent = 'Delivery details';
      details.append(detailsLabel, summary);
      card.append(title, route, details);
    } else {
      card.append(title, route, summary);
    }
    const nextStep = document.createElement('section');
    nextStep.className = 'driver-next-step';
    nextStep.setAttribute('aria-label', 'Next delivery action');
    const nextStepLabel = document.createElement('span');
    nextStepLabel.className = 'driver-next-step-label';
    nextStepLabel.textContent = 'YOUR NEXT STEP';
    const nextStepDetail = document.createElement('p');
    nextStepDetail.className = 'driver-next-step-detail';
    const progress = document.createElement('ol');
    progress.className = 'driver-parcel-progress';
    progress.setAttribute('aria-label', 'Delivery progress');
    const progressNames = ['Accept', 'Pickup', 'On the way', 'Delivered'];
    const progressIndex = ({ assigned: 0, accepted: 1, picked_up: 2, in_transit: 2, delivered: 3 })[order.status] ?? 0;
    progressNames.forEach((name, index) => {
      const item = document.createElement('li');
      item.textContent = name;
      if (index < progressIndex || order.status === 'delivered') item.className = 'is-complete';
      else if (index === progressIndex) item.className = 'is-current';
      progress.append(item);
    });
    nextStep.append(nextStepLabel, progress, nextStepDetail);
    card.append(nextStep);
    const fullMap=document.createElement('a');fullMap.className='open-booking-map';fullMap.textContent='Open full-screen tracking map ↗';
    fullMap.href='map.html';
  fullMap.addEventListener('click',()=>{try{sessionStorage.setItem('swiftHaulMapContext',JSON.stringify({waybill:order.waybill,pickup:order.pickup,dropoff:order.dropoff,status:order.status||'Booking route',pickupLat:order.pickup_latitude,pickupLng:order.pickup_longitude,dropoffLat:order.dropoff_latitude,dropoffLng:order.dropoff_longitude}));}catch{} });card.append(fullMap);

    // Driver-only, Uber Parcel-inspired tracking experience. GPS remains local to this device.
    if (app === 'driver' && ['accepted', 'picked_up', 'in_transit'].includes(order.status)) {
      const pickup = { lat: Number(order.pickup_latitude), lng: Number(order.pickup_longitude) };
      const dropoff = { lat: Number(order.dropoff_latitude), lng: Number(order.dropoff_longitude) };
      const validPoint = point => Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
        Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 && !(point.lat === 0 && point.lng === 0);
      const tracking = document.createElement('section');
      tracking.className = 'driver-tracking';
      const trackingHead = document.createElement('div');
      trackingHead.className = 'tracking-head';
      const trackingTitle = document.createElement('h4');
      trackingTitle.textContent = order.status === 'accepted' ? 'Head to pickup' : 'Continue to drop-off';
      const trackingState = document.createElement('span');
      trackingState.className = 'tracking-state';
      trackingState.textContent = 'GPS not started';
      trackingHead.append(trackingTitle, trackingState);

      const mapStage = document.createElement('div');
      mapStage.className = 'tracking-map-stage';
      const trackingMap = document.createElement('div');
      trackingMap.className = 'driver-tracking-map';
      trackingMap.setAttribute('role', 'region');
      trackingMap.setAttribute('aria-label', 'Live delivery route map');
      const mapTools = document.createElement('div');
      mapTools.className = 'tracking-map-tools';
      const recenter = document.createElement('button');
      recenter.type = 'button'; recenter.className = 'tracking-map-tool';
      recenter.textContent = '◎  Recenter';
      mapTools.append(recenter);
      const mapLegend = document.createElement('div');
      mapLegend.className = 'tracking-map-legend';
      mapLegend.innerHTML = '<span><i class="pickup-dot"></i> Pickup</span><span><i class="dropoff-dot"></i> Drop-off</span><span><i class="driver-dot"></i> You</span>';
      mapStage.append(trackingMap, mapTools, mapLegend);

      const tripSheet = document.createElement('div');
      tripSheet.className = 'tracking-trip-sheet';
      const etaRow = document.createElement('div');
      etaRow.className = 'tracking-eta-row';
      const etaBlock = document.createElement('div');
      etaBlock.className = 'tracking-eta';
      const etaValue = document.createElement('strong');
      etaValue.textContent = '—';
      const etaCaption = document.createElement('span');
      etaCaption.textContent = 'Estimated arrival';
      etaBlock.append(etaValue, etaCaption);
      const distanceBlock = document.createElement('div');
      distanceBlock.className = 'tracking-distance';
      const distanceValue = document.createElement('strong');
      distanceValue.textContent = 'Route pending';
      const distanceCaption = document.createElement('span');
      distanceCaption.textContent = 'Road distance';
      distanceBlock.append(distanceValue, distanceCaption);
      etaRow.append(etaBlock, distanceBlock);

      const routeProgress = document.createElement('div');
      routeProgress.className = 'tracking-route-progress';
      const progressTrack = document.createElement('div');
      progressTrack.className = 'tracking-progress-track';
      const progressFill = document.createElement('span');
      progressFill.className = 'tracking-progress-fill';
      progressTrack.append(progressFill);
      const routeLabels = document.createElement('div');
      routeLabels.className = 'tracking-route-labels';
      const pickupLabel = document.createElement('span');
      pickupLabel.textContent = order.pickup || 'Pickup location';
      const dropoffLabel = document.createElement('span');
      dropoffLabel.textContent = order.dropoff || 'Destination';
      routeLabels.append(pickupLabel, dropoffLabel);
      routeProgress.append(progressTrack, routeLabels);

      const trackingActions = document.createElement('div');
      trackingActions.className = 'tracking-actions';
      const startTracking = document.createElement('button');
      startTracking.type = 'button'; startTracking.className = 'primary';
      startTracking.textContent = 'Start GPS tracking';
      const stopTracking = document.createElement('button');
      stopTracking.type = 'button'; stopTracking.textContent = 'Stop';
      stopTracking.disabled = true;
      trackingActions.append(startTracking, stopTracking);
      const trackingNote = document.createElement('p');
      trackingNote.className = 'tracking-note';
      trackingNote.textContent = 'Your GPS position is shown on this device only. Customer and dispatch sharing is not enabled yet.';
      const trackingUpdated = document.createElement('small');
      trackingUpdated.className = 'tracking-updated';
      trackingUpdated.textContent = 'Allow location access to show your live position.';
      tripSheet.append(etaRow, routeProgress, trackingActions, trackingNote, trackingUpdated);
      tracking.append(trackingHead, mapStage, tripSheet);
      card.append(tracking);

      let map = null, driverMarker = null, accuracyRing = null, routeLine = null, watchId = null, mapsApi = null;
      let currentDriverPoint = null, currentDriverPosition = null;
      const points = [];
      if (validPoint(pickup)) points.push([pickup.lat, pickup.lng]);
      if (validPoint(dropoff)) points.push([dropoff.lat, dropoff.lng]);
      let mapLoaded = false;
      const fitRoute = () => {
        if (!map || !points.length || !mapsApi) return;
        const all = [...points, ...(currentDriverPoint ? [currentDriverPoint] : [])];
        if (all.length > 1) { const bounds = new mapsApi.LatLngBounds(); all.forEach(([lat,lng]) => bounds.extend({lat,lng})); map.fitBounds(bounds,52); }
        else { map.setCenter({lat:all[0][0],lng:all[0][1]}); map.setZoom(14); }
      };
      const updateRoute = async origin => {
        if (!validPoint(dropoff) || !origin) return;
        try {
          const url = 'https://router.project-osrm.org/route/v1/driving/' + origin[1] + ',' + origin[0] + ';' + dropoff.lng + ',' + dropoff.lat + '?overview=full&geometries=geojson&steps=false';
          const response = await fetch(url, { headers: { Accept: 'application/json' } });
          if (!response.ok) throw new Error('Routing unavailable');
          const data = await response.json(), route = data.routes?.[0];
          if (!route) throw new Error('No road route found');
          if (routeLine && mapsApi) routeLine.setPath(route.geometry.coordinates.map(([lng,lat])=>({lat,lng})));
          const km = route.distance / 1000;
          distanceValue.textContent = km < 10 ? km.toFixed(1) + ' km' : Math.round(km) + ' km';
          const mins = Math.max(1, Math.round(route.duration / 60));
          etaValue.textContent = mins >= 60 ? Math.floor(mins / 60) + ' hr ' + (mins % 60) + ' min' : mins + ' min';
          etaCaption.textContent = 'Estimated driving time'; distanceCaption.textContent = 'Road distance · route estimate';
        } catch { distanceValue.textContent = 'Unavailable'; etaValue.textContent = '—'; etaCaption.textContent = 'ETA unavailable'; distanceCaption.textContent = 'Road routing service unavailable'; }
      };
      const showPosition = position => {
        currentDriverPosition = position;
        const coords = position.coords;
        currentDriverPoint = [coords.latitude, coords.longitude];
        if (map && mapLoaded && mapsApi) {
          const point={lat:coords.latitude,lng:coords.longitude};
          if (!driverMarker) driverMarker = new mapsApi.Marker({map,position:point,title:'Your current position',icon:{path:mapsApi.SymbolPath.CIRCLE,scale:10,fillColor:'#176b52',fillOpacity:1,strokeColor:'#fff',strokeWeight:4}});
          else driverMarker.setPosition(point);
          if (!accuracyRing) accuracyRing = new mapsApi.Circle({map,center:point,radius:Math.max(10,coords.accuracy||10),strokeColor:'#176b52',strokeOpacity:.7,strokeWeight:1,fillColor:'#176b52',fillOpacity:.10,clickable:false});
          else {accuracyRing.setCenter(point);accuracyRing.setRadius(Math.max(10,coords.accuracy||10));}
        }
        trackingState.textContent = '● GPS active';
        trackingUpdated.textContent = 'Updated ' + new Date(position.timestamp).toLocaleTimeString('en-ZA') + ' · accuracy ±' + Math.round(coords.accuracy || 0) + ' m';
        progressFill.style.width = order.status === 'in_transit' ? '68%' : order.status === 'picked_up' ? '45%' : '18%';
        if (order.status === 'in_transit') updateRoute([coords.latitude, coords.longitude]);
      };
      if (window.SwiftHaulGoogleMaps && points.length) {
        window.SwiftHaulGoogleMaps.load().then(maps => {
          if (!trackingMap.isConnected) return;
          mapsApi=maps;
          map=new maps.Map(trackingMap,{center:{lat:points[0][0],lng:points[0][1]},zoom:12,mapTypeControl:false,streetViewControl:false,fullscreenControl:false,zoomControl:true,gestureHandling:'greedy',backgroundColor:'#111720'});
          const addPin=(point,title,color)=>new maps.Marker({map,position:{lat:point[0],lng:point[1]},title,icon:{path:maps.SymbolPath.CIRCLE,scale:10,fillColor:color,fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});
          if(validPoint(pickup))addPin([pickup.lat,pickup.lng],'Pickup','#e9edf2');
          if(validPoint(dropoff))addPin([dropoff.lat,dropoff.lng],'Drop-off','#9eb6d4');
          routeLine=new maps.Polyline({map,path:points.map(([lat,lng])=>({lat,lng})),strokeColor:'#9eb6d4',strokeOpacity:.98,strokeWeight:5});
          mapLoaded=true;fitRoute();if(points.length===2)updateRoute(order.status==='in_transit'&&currentDriverPoint?currentDriverPoint:[pickup.lat,pickup.lng]);
          if(currentDriverPosition)showPosition(currentDriverPosition);
          maps.event.addListener(map,'tilesloaded',()=>{trackingMap.dataset.googleMapReady='true';});
        }).catch(error=>{trackingNote.textContent=error.message+' Pickup and drop-off details remain available.';});
      } else { trackingMap.hidden=true; trackingNote.textContent='A route map needs valid pickup and destination coordinates. GPS can still be checked on this device.'; }
      startTracking.addEventListener('click', () => {
        if (!navigator.geolocation) {
          trackingState.textContent = 'GPS unavailable';
          trackingUpdated.textContent = 'This browser does not support device location.';
          return;
        }
        if (watchId !== null) return;
        trackingState.textContent = 'Getting GPS fix…';
        startTracking.disabled = true;
        navigator.geolocation.getCurrentPosition(position => {
          showPosition(position);
          startTracking.disabled = true;
          stopTracking.disabled = false;
          watchId = navigator.geolocation.watchPosition(showPosition, error => {
            trackingState.textContent = 'GPS signal interrupted';
            trackingUpdated.textContent = error.code === 1
              ? 'Location permission denied. Enable location access in browser settings.'
              : 'GPS refresh failed. Check device location services.';
            startTracking.disabled = false; stopTracking.disabled = true;
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
            watchId = null;
          }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
        }, error => {
          trackingState.textContent = 'GPS permission needed';
          trackingUpdated.textContent = error.code === 1
            ? 'Allow location access to start tracking.'
            : 'Could not get a GPS fix. Check device location services.';
          startTracking.disabled = false;
        }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
      });
      stopTracking.addEventListener('click', () => {
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        watchId = null;
        trackingState.textContent = 'Tracking paused';
        trackingUpdated.textContent = 'GPS updates have stopped on this device.';
        startTracking.disabled = false; stopTracking.disabled = true;
      });
      recenter.addEventListener('click', () => {
        if (map && currentDriverPoint) { map.panTo({lat:currentDriverPoint[0],lng:currentDriverPoint[1]}); map.setZoom(16); }
        else fitRoute();
      });
      const cleanupTracking = () => {
        if (watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
        watchId = null;
        if (map && mapsApi) mapsApi.event.clearInstanceListeners(map); if (driverMarker) driverMarker.setMap(null); if (accuracyRing) accuracyRing.setMap(null); if (routeLine) routeLine.setMap(null); map = null;
        activeTrackingCleanups.delete(cleanupTracking);
      };
      activeTrackingCleanups.add(cleanupTracking);
    }
    if (app !== 'driver') {
      for (const [kind,label] of [['pickup','Pickup'],['dropoff','Drop-off']]) {
        const lat = order[kind + '_latitude'], lng = order[kind + '_longitude'];
        if (lat == null || lng == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) continue;
        const location = document.createElement('p');
        location.textContent = label + ' coordinates: ' + Number(lat).toFixed(6) + ', ' + Number(lng).toFixed(6);
        card.append(location);
        const mapLink = document.createElement('a');
        mapLink.href = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng);
        mapLink.target = '_blank'; mapLink.rel = 'noopener noreferrer'; mapLink.textContent = 'Open ' + label.toLowerCase() + ' pin in Maps';
        card.append(mapLink);
      }
    }

    if (order.scheduled_at) {
      const scheduled = document.createElement('p');
      scheduled.textContent = 'Requested pickup: ' + new Date(order.scheduled_at).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' });
      card.append(scheduled);
    }
    if (order.proof && app === 'company') {
      const proof = document.createElement('p');
      proof.textContent = 'Proof of delivery received' + (order.proof.recipient_name ? ' · ' + order.proof.recipient_name : '') + '.';
      card.append(proof);
    }
    if (order.status === 'failed' && order.failure_reason) {
      const reason = document.createElement('p');
      reason.textContent = 'Failure reason: ' + order.failure_reason;
      card.append(reason);
    }

    if (app === 'driver') {
      const nextCopy = {
        assigned: 'Review the route, then accept this delivery to begin.',
        accepted: order.arrived_pickup_at ? (order.paid_at || order.payment_method === 'cash' ? 'Pickup arrival is saved. Confirm pickup when the parcel is ready.' : 'Pickup arrival is saved. Waiting for customer payment before pickup.') : 'Travel to the pickup address. Tap the button here when you arrive.',
        picked_up: 'The parcel is collected. Start the trip to the delivery address.',
        in_transit: order.arrived_dropoff_at ? 'Drop-off arrival is saved. Complete the recipient and proof-of-delivery steps below.' : 'Travel to the drop-off address. Tap the button here when you arrive.'
      };
      nextStepDetail.textContent = nextCopy[order.status] || 'Follow the delivery details below.';
      if (order.recipient) {
        const recipient = document.createElement('p');
        recipient.textContent = 'Recipient: ' + order.recipient;
        card.append(recipient);
      }
      if (order.status === 'assigned') makeButton(nextStep, 'Accept delivery', { waybill: order.waybill, action: 'accept' });
      if (order.status === 'accepted') {
        if (!order.arrived_pickup_at) {
          makeButton(nextStep, "I've arrived at pickup", { waybill: order.waybill, action: 'arrive_pickup' });
          const arrivalHint = document.createElement('p');
          arrivalHint.className = 'delivery-payment-wait';
          arrivalHint.textContent = 'Save your arrival at the pickup address first. Pickup confirmation becomes available after that is recorded.';
          nextStep.append(arrivalHint);
        } else if (order.paid_at || order.payment_method === 'cash') {
          const arrived = document.createElement('p');
          arrived.className = 'delivery-checkpoint-saved';
          arrived.textContent = 'Pickup arrival recorded · ' + new Date(order.arrived_pickup_at).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' });
          nextStep.append(arrived);
          makeButton(nextStep, 'Confirm pickup', { waybill: order.waybill, action: 'pickup' });
        } else {
          const arrived = document.createElement('p');
          arrived.className = 'delivery-checkpoint-saved';
          arrived.textContent = 'Pickup arrival recorded. Waiting for customer payment before pickup confirmation.';
          nextStep.append(arrived);
          const waiting = document.createElement('p');
          waiting.className = 'delivery-payment-wait';
          waiting.textContent = order.payment_method === 'card'
            ? 'Waiting for Paystack payment confirmation before pickup.'
            : 'Waiting for the customer to choose Paystack or cash before pickup.';
          nextStep.append(waiting);
        }
      }
      if (order.status === 'picked_up') makeButton(nextStep, 'Start delivery', { waybill: order.waybill, action: 'in_transit' });
      if (order.status === 'in_transit') {
        if (!order.arrived_dropoff_at) {
          makeButton(nextStep, "I've arrived at drop-off", { waybill: order.waybill, action: 'arrive_dropoff' });
          const arrivalHint = document.createElement('p');
          arrivalHint.className = 'delivery-payment-wait';
          arrivalHint.textContent = 'Record your arrival at the delivery address. You can then confirm delivery with the recipient PIN.';
          nextStep.append(arrivalHint);
        } else {
          const arrived = document.createElement('p');
          arrived.className = 'delivery-checkpoint-saved';
          arrived.textContent = 'Drop-off arrival recorded · ' + new Date(order.arrived_dropoff_at).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' });
          nextStep.append(arrived);
        }
        if (order.proof) {
          const proofNote = document.createElement('p');
          proofNote.textContent = 'Proof photo uploaded' + (order.proof.recipient_name ? ' · Recipient: ' + order.proof.recipient_name : '') + '.';
          card.append(proofNote);
          const form = document.createElement('form');
          const label = document.createElement('label');
          label.textContent = 'Recipient four-digit PIN';
          const pin = document.createElement('input');
          pin.name = 'pin';
          pin.inputMode = 'numeric';
          pin.pattern = '[0-9]{4}';
          pin.maxLength = 4;
          pin.required = true;
          pin.autocomplete = 'off';
          label.append(pin);
          const submit = document.createElement('button');
          submit.type = 'submit';
          submit.textContent = 'Confirm delivery';
          form.append(label, submit);
          form.addEventListener('submit', event => {
            event.preventDefault();
            action({ waybill: order.waybill, action: 'complete', pin: pin.value }, submit);
            pin.value = '';
          });
          card.append(form);
        } else {
          const form = document.createElement('form');
          const fileLabel = document.createElement('label');
          fileLabel.textContent = 'Proof-of-delivery photo (JPEG, PNG or WebP; max 10 MB)';
          const file = document.createElement('input');
          file.type = 'file';
          file.accept = 'image/jpeg,image/png,image/webp';
          file.required = true;
          fileLabel.append(file);
          const recipientLabel = document.createElement('label');
          recipientLabel.textContent = 'Recipient name (optional)';
          const recipient = document.createElement('input');
          recipient.maxLength = 120;
          recipientLabel.append(recipient);
          const notesLabel = document.createElement('label');
          notesLabel.textContent = 'Delivery notes (optional)';
          const notes = document.createElement('input');
          notes.maxLength = 500;
          notesLabel.append(notes);
          const submit = document.createElement('button');
          submit.type = 'submit';
          submit.textContent = 'Upload proof photo';
          form.append(fileLabel, recipientLabel, notesLabel, submit);
          form.addEventListener('submit', async event => {
            event.preventDefault();
            const selected = file.files?.[0];
            if (!selected) return;
            if (selected.size > 10 * 1024 * 1024) {
              message.textContent = 'Choose an image smaller than 10 MB.';
              return;
            }
            submit.disabled = true;
            message.textContent = 'Uploading proof photo…';
            try {
              const client = window.swiftHaulSupabase;
              const { data: upload, error: initError } = await client.functions.invoke('pod-upload', {
                body: { action: 'create', waybill: order.waybill, content_type: selected.type, size: selected.size }
              });
              if (initError || upload?.error) throw new Error(upload?.error || initError.message);
              const { error: storageError } = await client.storage.from('delivery-proof')
                .uploadToSignedUrl(upload.path, upload.token, selected, { contentType: selected.type, upsert: false });
              if (storageError) throw storageError;
              const { data: confirmed, error: confirmError } = await client.functions.invoke('pod-upload', {
                body: { action: 'confirm', waybill: order.waybill, path: upload.path, recipient_name: recipient.value, notes: notes.value }
              });
              if (confirmError || confirmed?.error) throw new Error(confirmed?.error || confirmError.message);
              await load();
              message.textContent = 'Proof photo uploaded. Enter the recipient PIN to complete delivery.';
            } catch (error) {
              message.textContent = error.message || 'Unable to upload proof photo.';
            } finally {
              submit.disabled = false;
            }
          });
          card.append(form);
        }
      }
      if (['accepted', 'picked_up', 'in_transit'].includes(order.status)) {
        const form = document.createElement('form');
        const label = document.createElement('label');
        label.textContent = 'Reason delivery cannot be completed';
        const reason = document.createElement('input');
        reason.maxLength = 300;
        reason.required = true;
        label.append(reason);
        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.textContent = 'Report failed delivery';
        form.append(label, submit);
        form.addEventListener('submit', event => {
          event.preventDefault();
          action({ waybill: order.waybill, action: 'fail', reason: reason.value.trim() }, submit);
        });
        card.append(form);
      }
    } else if (!['delivered', 'failed', 'cancelled'].includes(order.status)) {
      const form = document.createElement('form');
      const label = document.createElement('label');
      label.textContent = 'Approved driver account ID';
      const id = document.createElement('input');
      id.required = true;
      id.maxLength = 36;
      id.pattern = '[0-9a-fA-F-]{36}';
      label.append(id);
      const submit = document.createElement('button');
      submit.type = 'submit';
      submit.textContent = 'Assign driver';
      form.append(label, submit);
      form.addEventListener('submit', event => {
        event.preventDefault();
        action({ waybill: order.waybill, action: 'assign', driver_id: id.value.trim() }, submit);
      });
      card.append(form);
    }
    if (app === 'driver' && ['delivered','failed','cancelled'].includes(order.status) && historyList()) { const history=historyList(); if(history.children.length===1 && history.firstElementChild?.textContent?.includes('No completed')) history.replaceChildren(); history.append(card); }
    else list.append(card);
  }

  refresh.addEventListener('click', load);
  document.addEventListener('account-ready', () => { active = true; load(); });
  document.addEventListener('account-cleared', () => {
    active = false;
    requestNumber++;
    for (const cleanup of activeTrackingCleanups) cleanup();
    activeTrackingCleanups.clear();
    list.replaceChildren();
    historyList()?.replaceChildren();
    message.textContent = '';
  });
  document.addEventListener('guest-preview', () => {
    active = false;
    requestNumber++;
    list.replaceChildren();
    historyList()?.replaceChildren();
    message.textContent = 'Sign in to access assigned deliveries and company dispatch.';
  });
}
