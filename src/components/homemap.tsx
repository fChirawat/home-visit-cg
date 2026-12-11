'use client';
// owner request: "ตำแหน่งบ้าน" in 1. ข้อมูลผู้ป่วย — the house position is picked on a map (OpenStreetMap via Leaflet).
// Value format: "lat, lng" with 5 decimals (same as the gps field); '' = not set.
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import { Btn, msg } from './ui';

/** อ.เชียงของ — where the map opens when the house has no position yet */
const HOME: [number, number] = [20.2636, 100.4048];

export const parseLoc = (v?: string): [number, number] | null => {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v || '');
  return m ? [Number(m[1]), Number(m[2])] : null;
};
export const fmtLoc = (lat: number, lng: number) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
/** opens the position in Google Maps (directions on a phone) */
export const mapsUrl = (v: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.replace(/\s+/g, ''));

const pin = (L: typeof Leaflet) =>
  L.divIcon({
    className: 'hmpin',
    html: '<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:#d32f2f;border:2px solid #fff;transform:rotate(-45deg);box-shadow:0 1px 4px rgba(0,0,0,.5)"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 22],
  });

/**
 * The map. Editable (`id` given): tap the map or drag the pin to set the position; the value is kept in a
 * hidden input `#<id>` so the patient form reads it like every other field. Read-only: just shows the pin.
 */
export function HomeMap({ v, id }: { v?: string; id?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<{ set: (ll: [number, number] | null, fly?: boolean) => void } | null>(null);
  const [val, setVal] = useState(parseLoc(v) ? v!.trim() : '');
  const edit = !!id;

  useEffect(() => {
    let map: Leaflet.Map | null = null;
    let off = false;
    void import('leaflet').then((mod) => {
      const L = (mod as unknown as { default?: typeof Leaflet }).default || (mod as typeof Leaflet);
      if (off || !box.current) return;
      const start = parseLoc(v);
      map = L.map(box.current, { scrollWheelZoom: false, dragging: true, tap: true } as Leaflet.MapOptions).setView(
        start || HOME,
        start ? 17 : 13,
      );
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);
      let mk: Leaflet.Marker | null = null;
      const set = (ll: [number, number] | null, fly = false) => {
        if (!map) return;
        if (!ll) {
          mk?.remove();
          mk = null;
          setVal('');
          return;
        }
        if (!mk) {
          mk = L.marker(ll, { icon: pin(L), draggable: edit }).addTo(map);
          mk.on('dragend', () => {
            const p = mk!.getLatLng();
            setVal(fmtLoc(p.lat, p.lng));
          });
        } else mk.setLatLng(ll);
        setVal(fmtLoc(ll[0], ll[1]));
        if (fly) map.setView(ll, Math.max(map.getZoom(), 17));
      };
      if (start) set(start);
      if (edit) map.on('click', (e: Leaflet.LeafletMouseEvent) => set([e.latlng.lat, e.latlng.lng]));
      api.current = { set };
    });
    return () => {
      off = true;
      api.current = null;
      map?.remove();
    };
    // the map is built once per mount; later changes go through api.current
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const here = () => {
    if (!navigator.geolocation) return msg('อุปกรณ์นี้ไม่รองรับพิกัดตำแหน่ง');
    navigator.geolocation.getCurrentPosition(
      (g) => api.current?.set([g.coords.latitude, g.coords.longitude], true),
      () => msg('ขอตำแหน่งไม่สำเร็จ ตรวจสอบว่าอนุญาตให้เข้าถึงตำแหน่งแล้ว'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div className="hmap" data-extra>
      {edit ? <input type="hidden" id={id} value={val} readOnly /> : null}
      {edit ? <small className="ex">แตะบนแผนที่เพื่อปักหมุดบ้าน (ลากหมุดเพื่อขยับได้)</small> : null}
      <div
        ref={box}
        style={{ height: edit ? 300 : 220, width: '100%', borderRadius: 8, border: '1px solid var(--bd)', marginTop: 6, zIndex: 0 }}
      />
      <div className="ac" style={{ marginTop: 8, alignItems: 'center' }}>
        <span className="hml">{val ? `พิกัด ${val}` : 'ยังไม่ได้ปักหมุด'}</span>
        {edit ? <Btn l="ใช้ตำแหน่งปัจจุบัน" on={here} s /> : null}
        {edit && val ? <Btn l="ล้างตำแหน่ง" on={() => api.current?.set(null)} s /> : null}
        {!edit && val ? (
          <a className="btn s" href={mapsUrl(val)} target="_blank" rel="noopener noreferrer">
            เปิดใน Google Maps
          </a>
        ) : null}
      </div>
    </div>
  );
}
