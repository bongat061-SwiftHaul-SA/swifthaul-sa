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
  const point = p => ({lat:Number(p.lat ?? p.latitude),lng:Number(p.lng ?? p.longitude)});
  window.SwiftHaulGoogleMaps = {load,createRouteMap:async(element,pickup,dropoff,onError=()=>{})=>{
    const maps=await load(),a=point(pickup),b=point(dropoff);
    if(!Number.isFinite(a.lat)||!Number.isFinite(a.lng)||!Number.isFinite(b.lat)||!Number.isFinite(b.lng))throw new Error('Pickup or drop-off coordinates are invalid.');
    const map=new maps.Map(element,{center:a,zoom:12,mapTypeControl:false,streetViewControl:false,fullscreenControl:false,zoomControl:true,gestureHandling:'greedy',backgroundColor:'#e4e9ed'});
    const bounds=new maps.LatLngBounds();bounds.extend(a);bounds.extend(b);
    const marker=(position,title,color)=>new maps.Marker({map,position,title,icon:{path:maps.SymbolPath.CIRCLE,scale:10,fillColor:color,fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});
    marker(a,'Pickup','#176b52');marker(b,'Drop-off','#9eb6d4');
    const direct=new maps.Polyline({map,path:[a,b],strokeColor:'#9eb6d4',strokeOpacity:.9,strokeWeight:5});map.fitBounds(bounds,52);
    const service=new maps.DirectionsService();
    service.route({origin:a,destination:b,travelMode:maps.TravelMode.DRIVING},(result,status)=>{
      if(status==='OK'&&result?.routes?.[0]){direct.setPath(result.routes[0].overview_path);map.fitBounds(result.routes[0].bounds,52);}
      else onError(new Error('Google road routing is temporarily unavailable; showing the direct pickup-to-drop-off connection.'));
    });
    maps.event.addListener(map,'tilesloaded',()=>{element.dataset.googleMapReady='true';});
    let driverMarker=null,driverPoint=null;
    return {map,fitRoute:()=>{const fitBounds=new maps.LatLngBounds();fitBounds.extend(a);fitBounds.extend(b);if(driverPoint)fitBounds.extend(driverPoint);map.fitBounds(fitBounds,52);},setDriverPosition:position=>{const next=point(position);if(!Number.isFinite(next.lat)||!Number.isFinite(next.lng))return;driverPoint=next;if(!driverMarker)driverMarker=new maps.Marker({map,position:next,title:'Driver live location',zIndex:1000,icon:{path:maps.SymbolPath.CIRCLE,scale:9,fillColor:'#176b52',fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});else driverMarker.setPosition(next);},destroy:()=>{maps.event.clearInstanceListeners(map);if(driverMarker)driverMarker.setMap(null);map.unbindAll();}};
  }};
})();
