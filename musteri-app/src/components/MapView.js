import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './map.css';

const pinIcon = (emoji, color) =>
  L.divIcon({
    className: '',
    html: `<div class="map-pin" style="background:${color}">${emoji}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });

// markers: [{ lat, lng, emoji, color, label }]
// onPick: haritaya tıklanınca { lat, lng } ile çağrılır (yoksa tıklama devre dışı)
export default function MapView({ center, markers = [], onPick, height = 280 }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    map.current = L.map(el.current).setView([center.lat, center.lng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    map.current.on('click', (e) => {
      if (pickRef.current) pickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    setTimeout(() => map.current && map.current.invalidateSize(), 150);
    return () => {
      map.current.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (map.current) map.current.setView([center.lat, center.lng], map.current.getZoom());
  }, [center.lat, center.lng]);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.clearLayers();
    markers.forEach((m) => {
      L.marker([m.lat, m.lng], { icon: pinIcon(m.emoji, m.color) })
        .bindTooltip(m.label || '')
        .addTo(layer.current);
    });
  }, [markers]);

  return <div ref={el} className="map-box" style={{ height }} />;
}
