import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';
(() => {
  const app = document.body.dataset.app;
  if (!["customer", "company"].includes(app)) return;
  const styles = document.createElement("style");
  styles.textContent = ".live-driver-view{margin-top:16px;padding:15px;border:1px solid #344253;border-radius:16px;background:linear-gradient(145deg,#17212d,#101720);color:#edf2f6;box-shadow:0 10px 24px #07101a18}.live-driver-view button{min-height:42px;border:1px solid #dce2e8;border-radius:11px;padding:10px 15px;background:#e7ecf1;color:#111923;font-weight:850;font-size:11px}.live-driver-view button:focus-visible{outline:3px solid #aeb9c5;outline-offset:3px}.live-driver-view .live-driver-map{height:250px;margin-top:12px;border:1px solid #344253;border-radius:13px;overflow:hidden;background:#e4e9ed}.live-driver-view .live-driver-status{margin:10px 0 0;font-size:11px;line-height:1.6;color:#b8c3ce}.live-driver-view .live-driver-status[data-state=live]:before{content:'LIVE · ';color:#dce4eb;font-weight:900;letter-spacing:.08em}.live-driver-view .live-driver-status[data-state=stale]{color:#e7c994}.live-driver-view .live-driver-status[data-state=error]{color:#f0aeb4}.live-driver-view[hidden]{display:none}@media(max-width:520px){.live-driver-view .live-driver-map{height:220px}.live-driver-view button{width:100%}}@media(prefers-reduced-motion:reduce){.live-driver-view *{transition:none!important}}";
  document.head.append(styles);
  let active = false;
  const viewers = new Map();
  const getClient = () => window.swiftHaulSupabase;
  const isActiveCard = card => ["accepted", "picked_up", "in_transit"].includes(card.dataset.deliveryStatus) ||
    /ACCEPTED|PICKED UP|IN TRANSIT/i.test(card.querySelector(".status")?.textContent || card.textContent);
  const waybillOf = card => card.dataset.waybill || card.querySelector(".waybill")?.textContent?.trim() || card.querySelector("h3")?.textContent?.trim();
  async function readLocation(waybill) {
    const client = getClient();
    if (!client) throw new Error("Secure account connection unavailable.");
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (sessionError || !token) throw new Error("Your secure session has expired. Please sign in again.");
    const endpoint = new URL("/functions/v1/driver-location", SUPABASE_URL);
    endpoint.searchParams.set("waybill", waybill);
    const response = await fetch(endpoint.toString(), {
      method: "GET",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + token, Accept: "application/json" },
      cache: "no-store"
    });
    const contentType = response.headers.get("content-type") || "";
    const raw = await response.text();
    if (!contentType.toLowerCase().includes("application/json")) {
      console.error("Driver location endpoint returned a non-JSON response:", response.status, raw.slice(0, 240));
      throw new Error(response.status === 404 ? "Live tracking service was not found. Please contact support." : "Live tracking service returned an unexpected response. Please try again shortly.");
    }
    let data;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch { throw new Error("Live tracking service returned invalid data. Please try again."); }
    if (!response.ok || data?.error) throw new Error(data?.error || "Unable to load driver location.");
    return data;
  }
  function attach(card) {
    const waybill = waybillOf(card);
    if (!waybill || card.querySelector(".live-driver-view") || !isActiveCard(card)) return;
    const box = document.createElement("section");
    box.className = "live-driver-view";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Track driver live";
    const status = document.createElement("p");
    status.className = "live-driver-status";
    status.textContent = "Google Maps tracking appears while the driver has enabled location sharing.";
    const mapNode = document.createElement("div");
    mapNode.className = "live-driver-map";
    mapNode.hidden = true;
    box.append(button, status, mapNode);
    card.append(box);
    let map = null, maps = null, driverMarker = null, pickupMarker = null, dropoffMarker = null, routeLine = null, timer = null, trackingEnabled = false, refreshing = false;
    let routeRequested = false;
    const ensureMap = async (point, pickup, dropoff, hasPickup, hasDropoff) => {
      if (map) return;
      if (!window.SwiftHaulGoogleMaps?.load) throw new Error("Google Maps is not configured on this page. Please refresh and try again.");
      maps = await window.SwiftHaulGoogleMaps.load();
      const center = point || (hasPickup ? pickup : dropoff);
      if (!center) throw new Error("Waiting for booking location details before displaying Google Maps.");
      map = new maps.Map(mapNode, { center: { lat: center[1], lng: center[0] }, zoom: 13, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, zoomControl: true, gestureHandling: "greedy", backgroundColor: "#e4e9ed" });
      const bounds = new maps.LatLngBounds();
      if (hasPickup) {
        pickupMarker = new maps.Marker({ map, position: { lat: pickup[1], lng: pickup[0] }, title: "Pickup", icon: { path: maps.SymbolPath.CIRCLE, scale: 9, fillColor: "#176b52", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
        bounds.extend({ lat: pickup[1], lng: pickup[0] });
      }
      if (hasDropoff) {
        dropoffMarker = new maps.Marker({ map, position: { lat: dropoff[1], lng: dropoff[0] }, title: "Drop-off", icon: { path: maps.SymbolPath.CIRCLE, scale: 9, fillColor: "#9eb6d4", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
        bounds.extend({ lat: dropoff[1], lng: dropoff[0] });
      }
      if (hasPickup && hasDropoff) {
        routeLine = new maps.Polyline({ map, path: [{ lat: pickup[1], lng: pickup[0] }, { lat: dropoff[1], lng: dropoff[0] }], strokeColor: "#9eb6d4", strokeOpacity: .9, strokeWeight: 4 });
        if (!routeRequested) {
          routeRequested = true;
          const service = new maps.DirectionsService();
          service.route({ origin: { lat: pickup[1], lng: pickup[0] }, destination: { lat: dropoff[1], lng: dropoff[0] }, travelMode: maps.TravelMode.DRIVING }, (result, resultStatus) => {
            if (resultStatus === "OK" && result?.routes?.[0]) {
              routeLine.setPath(result.routes[0].overview_path);
              map.fitBounds(result.routes[0].bounds, 48);
            } else {
              status.textContent = "Google Maps is showing the pickup-to-drop-off connection; road directions are temporarily unavailable.";
            }
          });
        }
      }
      if (point) {
        driverMarker = new maps.Marker({ map, position: { lat: point[1], lng: point[0] }, title: "Driver live location", zIndex: 1000, icon: { path: maps.SymbolPath.CIRCLE, scale: 9, fillColor: "#16845b", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
        bounds.extend({ lat: point[1], lng: point[0] });
      }
      if (!bounds.isEmpty()) map.fitBounds(bounds, 48);
      mapNode.hidden = false;
      requestAnimationFrame(() => maps.event.trigger(map, "resize"));
    };
    const refresh = async () => {
      if (refreshing || !trackingEnabled || document.hidden) return;
      refreshing = true;
      try {
        const result = await readLocation(waybill);
        const p = result.location;
        const point = p ? [Number(p.longitude), Number(p.latitude)] : null;
        if (point && !point.every(Number.isFinite)) throw new Error("Invalid location update.");
        const pickup = [Number(card.dataset.pickupLng), Number(card.dataset.pickupLat)];
        const dropoff = [Number(card.dataset.dropoffLng), Number(card.dataset.dropoffLat)];
        const hasPickup = pickup.every(Number.isFinite) && pickup[0] !== 0 && pickup[1] !== 0;
        const hasDropoff = dropoff.every(Number.isFinite) && dropoff[0] !== 0 && dropoff[1] !== 0;
        if (point || hasPickup || hasDropoff) {
          await ensureMap(point, pickup, dropoff, hasPickup, hasDropoff);
          if (point && maps && map) {
            const position = { lat: point[1], lng: point[0] };
            if (!driverMarker) driverMarker = new maps.Marker({ map, position, title: "Driver live location", zIndex: 1000, icon: { path: maps.SymbolPath.CIRCLE, scale: 9, fillColor: "#16845b", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
            else driverMarker.setPosition(position);
          }
        }
        if (!p) {
          status.dataset.state = "stale";
          status.textContent = result.message || "Google Maps shows the booking route. Waiting for your driver to share a live location.";
          if (!map) status.textContent += " Booking location details are not available yet.";
          return;
        }
        const ageMs = Date.now() - new Date(p.updated_at).getTime();
        status.dataset.state = ageMs > 60000 ? "stale" : "live";
        status.textContent = "Location updated " + new Date(p.updated_at).toLocaleTimeString("en-ZA") + (ageMs > 60000 ? " · update may be delayed" : "") +
          (p.accuracy_m == null ? "" : " · GPS accuracy ±" + Math.round(p.accuracy_m) + " m");
      } catch (error) { status.dataset.state = "error"; status.textContent = error.message; }
      finally { refreshing = false; }
    };
    const stopPolling = () => { if (timer) clearInterval(timer); timer = null; };
    const startPolling = () => {
      if (!trackingEnabled || document.hidden || timer) return;
      refresh();
      timer = setInterval(refresh, 10000);
    };
    const onVisibilityChange = () => { if (document.hidden) stopPolling(); else startPolling(); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    button.addEventListener("click", () => {
      if (trackingEnabled) {
        trackingEnabled = false;
        stopPolling();
        if (map) maps?.event?.clearInstanceListeners(map);
        [driverMarker, pickupMarker, dropoffMarker].forEach(marker => marker?.setMap(null));
        routeLine?.setMap(null);
        map = null; maps = null; driverMarker = pickupMarker = dropoffMarker = routeLine = null; routeRequested = false;
        mapNode.replaceChildren();
        mapNode.hidden = true;
        button.textContent = "Track driver live";
        status.textContent = "Live tracking paused.";
        return;
      }
      trackingEnabled = true;
      button.textContent = "Pause live tracking";
      status.dataset.state = "stale";
      status.textContent = "Connecting to Google Maps and your driver’s live GPS…";
      startPolling();
    });
    viewers.set(waybill, () => {
      trackingEnabled = false;
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (map) maps?.event?.clearInstanceListeners(map);
      [driverMarker, pickupMarker, dropoffMarker].forEach(marker => marker?.setMap(null));
      routeLine?.setMap(null);
    });
  }
  function scan() {
    if (!active || document.body.dataset.guestPreview === "true") return;
    const root = app === "customer" ? document.getElementById("ordersContainer") : document.querySelector("#dispatches .operations-list");
    root?.querySelectorAll(".order").forEach(attach);
  }
  document.addEventListener("account-ready", () => { active = true; scan(); });
  const clear = () => { active = false; for (const dispose of viewers.values()) dispose(); viewers.clear(); };
  document.addEventListener("account-cleared", clear);
  document.addEventListener("guest-preview", clear);
  const observer = new MutationObserver(scan);
  observer.observe(document.body, { childList: true, subtree: true });
})();