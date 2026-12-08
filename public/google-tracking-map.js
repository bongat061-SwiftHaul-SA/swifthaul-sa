// Single shared Google Maps loader for every SwiftHaul app surface.
(() => {
  const load = () => {
    if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
    if (window.__swiftHaulGoogleMapsPromise) return window.__swiftHaulGoogleMapsPromise;
    const promise = new Promise((resolve, reject) => {
      const key = String(window.SWIFTHAUL_GOOGLE_MAPS_API_KEY || '').trim();
      if (!key) { reject(new Error('Google Maps key configuration is missing.')); return; }
      const callback = '__swiftHaulTrackingMapsReady';
      let timer;
      const cleanup = () => { if (timer) clearTimeout(timer); try { delete window[callback]; } catch {} };
      timer = setTimeout(() => { cleanup(); reject(new Error('Google Maps loading timed out.')); }, 15000);
      window[callback] = () => {
        cleanup();
        if (window.google?.maps?.Map) resolve(window.google.maps);
        else reject(new Error('Google Maps did not initialise correctly.'));
      };
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&callback=' + callback + '&loading=async&v=weekly';
      script.onerror = () => { cleanup(); reject(new Error('Google Maps could not be loaded.')); };
      document.head.append(script);
    });
    window.__swiftHaulGoogleMapsPromise = promise;
    promise.catch(() => { if (window.__swiftHaulGoogleMapsPromise === promise) window.__swiftHaulGoogleMapsPromise = null; });
    return promise;
  };
  const darkStyles = [
    {elementType:'geometry',stylers:[{color:'#17212b'}]},
    {elementType:'labels.text.fill',stylers:[{color:'#d5dde5'}]},
    {elementType:'labels.text.stroke',stylers:[{color:'#17212b'}]},
    {featureType:'administrative',elementType:'geometry.stroke',stylers:[{color:'#526170'}]},
    {featureType:'landscape',elementType:'geometry',stylers:[{color:'#1b2732'}]},
    {featureType:'poi',elementType:'geometry',stylers:[{color:'#202f3b'}]},
    {featureType:'poi',elementType:'labels.text.fill',stylers:[{color:'#aab8c5'}]},
    {featureType:'road',elementType:'geometry',stylers:[{color:'#344454'}]},
    {featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#0e1720'}]},
    {featureType:'road',elementType:'labels.text.fill',stylers:[{color:'#e1e8ef'}]},
    {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#536779'}]},
    {featureType:'transit',elementType:'geometry',stylers:[{color:'#293845'}]},
    {featureType:'water',elementType:'geometry',stylers:[{color:'#0b2638'}]},
    {featureType:'water',elementType:'labels.text.fill',stylers:[{color:'#83a9c2'}]}
  ];
  const vehicleSvg = angle => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7fafc"/><stop offset=".48" stop-color="#bfcbd5"/><stop offset="1" stop-color="#657887"/></linearGradient><linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5bd2ef"/><stop offset="1" stop-color="#17607e"/></linearGradient><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter></defs><g transform="rotate('+angle+' 32 32)"><ellipse cx="33" cy="47" rx="19" ry="7" fill="#000" opacity=".45" filter="url(#shadow)"/><path d="M14 24 30 14 49 22 33 33Z" fill="#e7edf2" stroke="#536575" stroke-width="1.4"/><path d="M14 24 33 33 33 49 14 39Z" fill="#7f909d" stroke="#435463" stroke-width="1.4"/><path d="M33 33 49 22 49 38 33 49Z" fill="url(#body)" stroke="#435463" stroke-width="1.4"/><path d="M21 24 30 18 42 23 33 29Z" fill="url(#glass)" stroke="#d8f5ff" stroke-width="1"/><path d="M33 29 42 23 42 34 33 40Z" fill="#15516c" stroke="#d8f5ff" stroke-width="1"/><path d="M17 38 21 40 21 45 17 43Z M43 43 47 40 47 45 43 48Z" fill="#17232d"/><path d="M14 25 17 23 17 39 14 40Z" fill="#f8fcff"/><path d="M47 22 50 21 50 37 47 39Z" fill="#f8fcff"/><path d="M27 16 31 14 49 22 45 24Z" fill="#fff" opacity=".65"/><circle cx="19" cy="40" r="2.3" fill="#17212b"/><circle cx="44" cy="46" r="2.3" fill="#17212b"/></g><circle cx="32" cy="32" r="30" fill="none" stroke="#67d9ff" stroke-opacity=".45" stroke-width="1.4"/></svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  };
  const createVehicleMarker = (map, maps, initial, title='Driver live location') => {
    let previous = null, current = point(initial), angle = 0;
    const icon = () => ({url:vehicleSvg(angle),scaledSize:new maps.Size(64,64),anchor:new maps.Point(32,32)});
    const marker = new maps.Marker({map,position:current,title,zIndex:10000,icon:icon(),optimized:true});
    return {
      marker,
      setPosition(value) {
        const next = point(value);
        if(!Number.isFinite(next.lat)||!Number.isFinite(next.lng)) return;
        if(previous) {
          const a=previous.lat*Math.PI/180,b=next.lat*Math.PI/180,dl=(next.lng-previous.lng)*Math.PI/180;
          const y=Math.sin(dl)*Math.cos(b),x=Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(dl);
          if(Math.hypot(y,x)>0.0000001) angle=(Math.atan2(y,x)*180/Math.PI+360)%360;
        }
        previous=next;current=next;marker.setPosition(next);marker.setIcon(icon());
      },
      setMap(value){marker.setMap(value);},
      getPosition(){return marker.getPosition();}
    };
  };
  const point = p => ({lat:Number(p.lat ?? p.latitude),lng:Number(p.lng ?? p.longitude)});
  window.SwiftHaulGoogleMaps = {load,darkStyles,createVehicleMarker,createRouteMap:async(element,pickup,dropoff,onError=()=>{})=>{
    const maps=await load(),a=point(pickup),b=point(dropoff);
    if(!Number.isFinite(a.lat)||!Number.isFinite(a.lng)||!Number.isFinite(b.lat)||!Number.isFinite(b.lng))throw new Error('Pickup or drop-off coordinates are invalid.');
    const map=new maps.Map(element,{center:a,zoom:12,mapTypeControl:false,streetViewControl:false,fullscreenControl:false,zoomControl:true,gestureHandling:'greedy',backgroundColor:'#17212b',styles:darkStyles});
    const bounds=new maps.LatLngBounds();bounds.extend(a);bounds.extend(b);
    const marker=(position,title,color)=>new maps.Marker({map,position,title,icon:{path:maps.SymbolPath.CIRCLE,scale:10,fillColor:color,fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});
    marker(a,'Pickup','#176b52');marker(b,'Drop-off','#9eb6d4');
    const direct=new maps.Polyline({map,path:[a,b],strokeColor:'#42d7ff',strokeOpacity:1,strokeWeight:6});map.fitBounds(bounds,52);
    const service=new maps.DirectionsService();
    service.route({origin:a,destination:b,travelMode:maps.TravelMode.DRIVING},(result,status)=>{
      if(status==='OK'&&result?.routes?.[0]){direct.setPath(result.routes[0].overview_path);map.fitBounds(result.routes[0].bounds,52);}
      else onError(new Error('Google road routing is temporarily unavailable; showing the direct pickup-to-drop-off connection.'));
    });
    maps.event.addListener(map,'tilesloaded',()=>{element.dataset.googleMapReady='true';});
    let driverMarker=null,driverPoint=null;
    return {map,fitRoute:()=>{const fitBounds=new maps.LatLngBounds();fitBounds.extend(a);fitBounds.extend(b);if(driverPoint)fitBounds.extend(driverPoint);map.fitBounds(fitBounds,52);},setDriverPosition:position=>{const next=point(position);if(!Number.isFinite(next.lat)||!Number.isFinite(next.lng))return;driverPoint=next;if(!driverMarker)driverMarker=createVehicleMarker(map,maps,next);else driverMarker.setPosition(next);},destroy:()=>{maps.event.clearInstanceListeners(map);if(driverMarker)driverMarker.setMap(null);map.unbindAll();}};
  }};
})();
