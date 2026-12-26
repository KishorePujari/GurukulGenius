// This standalone frame accepts only coordinates from its local file parent.
(() => {
  const map=L.map('map');
  let marker;
  function pin(point){
    if(marker)marker.setLatLng(point);
    else marker=L.marker(point).addTo(map);
  }
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.origin!=='null'||event.data?.type!=='center')return;
    const {latitude,longitude}=event.data;
    if(Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180){
      map.setView([latitude,longitude],16);
      pin([latitude,longitude]);
    }else if(!map.hasLayer(tiles))map.setView([22,79],4);
    if(!map.hasLayer(tiles))tiles.addTo(map);
  });
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,referrerPolicy:'origin',
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
  });
  tiles.once('tileerror',()=>parent.postMessage({type:'unavailable'},'*'));
  map.on('click',event=>{
    const point=event.latlng.wrap();
    pin(point);
    parent.postMessage({type:'selected',latitude:point.lat,longitude:point.lng},'*');
  });
  parent.postMessage({type:'ready'},'*');
})();
