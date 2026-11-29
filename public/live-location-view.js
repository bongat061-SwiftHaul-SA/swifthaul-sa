import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';
(() => {
  const app = document.body.dataset.app;
  if (!["customer", "company"].includes(app)) return;
  const styles = document.createElement("style");
  styles.textContent = ".live-driver-view{margin-top:16px;padding:15px;border:1px solid #344253;border-radius:16px;background:linear-gradient(145deg,#17212d,#101720);color:#edf2f6;box-shadow:0 10px 24px #07101a18}.live-driver-view button{min-height:42px;border:1px solid #dce2e8;border-radius:11px;padding:10px 15px;background:#e7ecf1;color:#111923;font-weight:850;font-size:11px}.live-driver-view button:focus-visible{outline:3px solid #aeb9c5;outline-offset:3px}.live-driver-view .live-driver-map{height:250px;margin-top:12px;border:1px solid #344253;border-radius:13px;overflow:hidden;background:#0e151e}.live-driver-view .live-driver-status{margin:10px 0 0;font-size:11px;line-height:1.6;color:#b8c3ce}.live-driver-view .live-driver-status[data-state=live]:before{content:'LIVE · ';color:#dce4eb;font-weight:900;letter-spacing:.08em}.live-driver-view .live-driver-status[data-state=stale]{color:#e7c994}.live-driver-view .live-driver-status[data-state=error]{color:#f0aeb4}.live-driver-view[hidden]{display:none}@media(max-width:520px){.live-driver-view .live-driver-map{height:220px}.live-driver-view button{width:100%}}@media(prefers-reduced-motion:reduce){.live-driver-view *{transition:none!important}}";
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
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + token,
        Accept: "application/json"
      },
      cache: "no-store"
    });
    const contentType = response.headers.get("content-type") || "";
    const raw = await response.text();
    if (!contentType.toLowerCase().includes("application/json")) {
      console.error("Driver location endpoint returned a non-JSON response:", response.status, raw.slice(0, 240));
      throw new Error(response.status === 404
        ? "Live tracking service was not found. Please contact support."
        : "Live tracking service returned an unexpected response. Please try again shortly.");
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
    status.textContent = "Driver location appears only while the driver has enabled sharing.";
    const mapNode = document.createElement("div");
    mapNode.className = "live-driver-map";
    mapNode.hidden = true;
    box.append(button, status, mapNode);
    card.append(box);
    let map = null, marker = null, timer = null, trackingEnabled = false, refreshing = false;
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
        if (window.maplibregl && (point || hasPickup || hasDropoff)) {
          if (!map) {
            const initialCenter = point || (hasPickup && hasDropoff
              ? [(pickup[0] + dropoff[0]) / 2, (pickup[1] + dropoff[1]) / 2]
              : hasPickup ? pickup : dropoff);
            map = new maplibregl.Map({ container: mapNode, center: initialCenter, zoom: 12, style: {
              version: 8, sources: { carto: { type: "raster", tiles: [
                "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
                "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
              ], tileSize: 256, attribution: "© OpenStreetMap contributors © CARTO" } },
              layers: [{ id: "carto-voyager", type: "raster", source: "carto" }]
            }});
            map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
            map.on("load", () => {
              if (marker && point) marker.setLngLat(point);
              const routePoints = [];
              if (hasPickup) routePoints.push(pickup);
              if (hasDropoff) routePoints.push(dropoff);
              if (routePoints.length === 2) {
                map.addSource("booking-route-overview", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: routePoints } } });
                map.addLayer({ id: "booking-route-overview-line", type: "line", source: "booking-route-overview", paint: { "line-color": "#aeb8c3", "line-width": 4, "line-dasharray": [2, 2], "line-opacity": 0.9 } });
              }
              if (hasPickup) new maplibregl.Marker({ color: "#176b52" }).setLngLat(pickup).setPopup(new maplibregl.Popup().setText("Pickup")).addTo(map);
              if (hasDropoff) new maplibregl.Marker({ color: "#9eb6d4" }).setLngLat(dropoff).setPopup(new maplibregl.Popup().setText("Drop-off")).addTo(map);
              const bounds = new maplibregl.LngLatBounds();
              if (hasPickup) bounds.extend(pickup);
              if (hasDropoff) bounds.extend(dropoff);
              if (point) bounds.extend(point);
              if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 0 });
            });
          }
          if (point) {
            if (!marker) {
              const el = document.createElement("div");
              el.style.cssText = "width:20px;height:20px;border:4px solid #fff;border-radius:50%;background:#16845b;box-shadow:0 2px 12px #0006";
              marker = new maplibregl.Marker({ element: el }).setLngLat(point).addTo(map);
            } else marker.setLngLat(point);
            if (map.loaded() && !hasPickup && !hasDropoff) map.easeTo({ center: point, duration: 500 });
          }
          mapNode.hidden = false;
          requestAnimationFrame(() => map?.resize());
        }
        if (!window.maplibregl) {
          mapNode.hidden = true;
        }
        if (!p) {
          status.dataset.state = "stale";
          status.textContent = result.message || "Booking route shown. Waiting for your driver to share a live location.";
          if (!window.maplibregl) status.textContent += " · Map display is unavailable on this device right now.";
          return;
        }
        const ageMs = Date.now() - new Date(p.updated_at).getTime();
        status.dataset.state = ageMs > 60000 ? "stale" : "live";
        status.textContent = "Location updated " + new Date(p.updated_at).toLocaleTimeString("en-ZA") + (ageMs > 60000 ? " · update may be delayed" : "") +
          (p.accuracy_m == null ? "" : " · GPS accuracy ±" + Math.round(p.accuracy_m) + " m") + (hasPickup && hasDropoff ? " · Dashed line is a location overview, not turn-by-turn road directions." : "") +
          (!window.maplibregl ? " · Live GPS is updating, but the map display is unavailable on this device right now." : "");
      } catch (error) { status.dataset.state = "error"; status.textContent = error.message; }
      finally { refreshing = false; }
    };
    const stopPolling = () => { if (timer) clearInterval(timer); timer = null; };
    const startPolling = () => {
      if (!trackingEnabled || document.hidden || timer) return;
      refresh();
      timer = setInterval(refresh, 10000);
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopPolling();
      else startPolling();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    button.addEventListener("click", () => {
      if (trackingEnabled) {
        trackingEnabled = false;
        stopPolling();
        if (map) { map.remove(); map = null; marker = null; }
        mapNode.hidden = true;
        button.textContent = "Track driver live";
        status.textContent = "Live tracking paused.";
        return;
      }
      trackingEnabled = true;
      button.textContent = "Pause live tracking";
      status.dataset.state = "stale";
      status.textContent = "Connecting to your driver’s live GPS…";
      startPolling();
    });
    viewers.set(waybill, () => {
      trackingEnabled = false;
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (map) map.remove();
    });
  }
  function scan() {
    if (!active || document.body.dataset.guestPreview === "true") return;
    const root = app === "customer" ? document.getElementById("ordersContainer") : document.querySelector("#dispatches .operations-list");
    root?.querySelectorAll(".order").forEach(attach);
  }
  document.addEventListener("account-ready", () => { active = true; scan(); });
  const clear = () => {
    active = false;
    for (const dispose of viewers.values()) dispose();
    viewers.clear();
  };
  document.addEventListener("account-cleared", clear);
  document.addEventListener("guest-preview", clear);
  const observer = new MutationObserver(scan);
  observer.observe(document.body, { childList: true, subtree: true });
})();
