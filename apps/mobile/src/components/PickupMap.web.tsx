import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Coordinates } from '../lib/externalLinks';

type Props = { pin: Coordinates | null; follow: boolean; onMove: (point: Coordinates) => void };

export function PickupMap({ pin, follow, onMove }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const marker = useRef<Leaflet.CircleMarker | null>(null);
  const move = useRef(onMove);
  move.current = onMove;
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const el = container.current!;
    const L = require('leaflet') as typeof Leaflet;
    const view = L.map(el, { scrollWheelZoom: false }).setView([7.7669, -72.225], 14);
    map.current = view;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(view);
    tiles.on('tileerror', () => setFailed(true));
    view.on('click', ({ latlng }) => move.current({ latitude: latlng.lat, longitude: latlng.lng }));
    marker.current = L.circleMarker([0, 0], {
      radius: 10, color: '#071832', weight: 4, fillColor: '#ffae16', fillOpacity: 1, interactive: false,
    });
    const observer = new ResizeObserver(() => view.invalidateSize());
    observer.observe(el);
    return () => { observer.disconnect(); tiles.off('tileerror'); view.remove(); map.current = null; };
  }, [revision]);
  useEffect(() => {
    if (!map.current || !marker.current) return;
    if (!pin) { marker.current.remove(); return; }
    const point: Leaflet.LatLngTuple = [pin.latitude, pin.longitude];
    if (follow) map.current.setView(point, 16);
    marker.current.setLatLng(point).addTo(map.current);
  }, [pin, follow, revision]);
  return <>
    <div ref={container} aria-label="Mapa del punto de auxilio" style={{ height: '100%', width: '100%', zIndex: 0 }} />
    {failed && <button style={{ position: 'absolute', top: 8, right: 8, padding: 10 }}
      onClick={() => { setFailed(false); setRevision(n => n + 1); }}>Recargar mapa</button>}
  </>;
}
