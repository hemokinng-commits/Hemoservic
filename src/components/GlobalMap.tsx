import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CurrencyCode,
  DistanceUnit,
  Language,
  LatLng,
  NearbyOnlineUnit,
  OsmServiceSpot,
  ServiceRequest,
  WorkshopWithMetrics,
} from '../types/truckaid';
import { formatDistance, formatMoney, interpolateLatLng } from '../utils/dispatch';
import { t } from '../utils/i18n';

interface GlobalMapProps {
  center: LatLng;
  zoom: number;
  driverLocation: LatLng;
  workshops: WorkshopWithMetrics[];
  nearbyUnits: NearbyOnlineUnit[];
  osmSpots: OsmServiceSpot[];
  showNearbyUnits: boolean;
  showOsmSpots: boolean;
  selectedWorkshopId: string | null;
  activeRequest: ServiceRequest | null;
  language: Language;
  distanceUnit: DistanceUnit;
  currency: CurrencyCode;
  onSelectWorkshop: (id: string) => void;
  onRequestWorkshop: (workshop: WorkshopWithMetrics) => void;
  onPickLocation?: (coords: LatLng) => void;
}

function makeDriverIcon() {
  return L.divIcon({
    className: 'truckaid-driver-pin',
    html: `<div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
      <div style="width:26px;height:26px;border-radius:999px;background:#E02424;border:3px solid #FFF;box-shadow:0 4px 14px rgba(224,36,36,0.65);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:10px;color:#fff;font-family:'Barlow Condensed',sans-serif;">SOS</div>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function makeWorkshopIcon(isAvailable: boolean, isSelected: boolean, isVerified: boolean) {
  const bg = isSelected ? '#F5B800' : isAvailable ? '#1D222B' : '#14171D';
  const fg = isSelected ? '#0B0D10' : isAvailable ? '#F5B800' : '#7E8799';
  const border = isSelected ? '#FFFFFF' : isVerified ? '#F5B800' : '#434C5E';
  return L.divIcon({
    className: 'truckaid-workshop-pin',
    html: `<div style="width:28px;height:28px;border-radius:8px;background:${bg};border:2px solid ${border};box-shadow:0 6px 14px rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;color:${fg};transform:${isSelected ? 'scale(1.16)' : 'scale(1)'};">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function makeServiceUnitIcon() {
  return L.divIcon({
    className: 'truckaid-unit-pin',
    html: `<div style="width:32px;height:32px;border-radius:8px;background:#F5B800;border:2px solid #0B0D10;box-shadow:0 0 0 3px rgba(245,184,0,0.35),0 8px 18px rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;color:#0B0D10;">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function makeLiveUnitIcon(role: 'driver' | 'mechanic') {
  const color = role === 'mechanic' ? '#22C55E' : '#38BDF8';
  const label = role === 'mechanic' ? 'M' : 'D';
  return L.divIcon({
    className: 'hemo-live-unit',
    html: `<div style="width:24px;height:24px;border-radius:999px;background:#0F141C;border:2px solid ${color};box-shadow:0 4px 12px rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;color:${color};font-size:10px;font-weight:800;font-family:'JetBrains Mono',monospace;">${label}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function makeOsmSpotIcon(kind: OsmServiceSpot['kind'], isSelected = false) {
  const color = kind === 'repair' ? '#C084FC' : '#F97316';
  const size = isSelected ? 26 : 20;
  const border = isSelected ? '2px solid #FFFFFF' : '1.5px solid #0B0D10';
  const shadow = isSelected
    ? '0 0 0 3px rgba(245,184,0,0.45),0 6px 16px rgba(0,0,0,0.85)'
    : '0 3px 10px rgba(0,0,0,0.7)';
  return L.divIcon({
    className: 'hemo-osm-spot',
    html: `<div style="width:${size}px;height:${size}px;border-radius:5px;background:${color};border:${border};box-shadow:${shadow};display:flex;align-items:center;justify-content:center;color:#0B0D10;font-size:${isSelected ? 11 : 9}px;font-weight:900;">${kind === 'repair' ? 'R' : 'F'}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function GlobalMap({
  center,
  zoom,
  driverLocation,
  workshops,
  nearbyUnits,
  osmSpots,
  showNearbyUnits,
  showOsmSpots,
  selectedWorkshopId,
  activeRequest,
  language,
  distanceUnit,
  currency,
  onSelectWorkshop,
  onRequestWorkshop,
  onPickLocation,
}: GlobalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;
  const copy = t(language);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('click', (evt: L.LeafletMouseEvent) => {
      onPickRef.current?.({ lat: evt.latlng.lat, lng: evt.latlng.lng });
    });

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      routeLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-center map smoothly when switching global cities or GPS lock
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo([center.lat, center.lng], zoom, { duration: 0.7 });
  }, [center.lat, center.lng, zoom]);

  // Draw driver + workshop markers
  useEffect(() => {
    const layer = layerGroupRef.current;
    if (!layer) return;
    layer.clearLayers();

    // Driver pin
    const driverMarker = L.marker([driverLocation.lat, driverLocation.lng], {
      icon: makeDriverIcon(),
      zIndexOffset: 500,
    }).bindPopup(
      `<div style="font-size:12px;line-height:1.5;min-width:160px;">
        <strong style="color:#FF6B6B;">${language === 'ar' ? 'موقع الشاحنة المعطلة' : 'Stranded Truck Location'}</strong>
        <div style="color:#A0A9B8;font-family:'JetBrains Mono',monospace;font-size:11px;margin-top:4px;">
          ${driverLocation.lat.toFixed(4)}, ${driverLocation.lng.toFixed(4)}
        </div>
      </div>`
    );
    driverMarker.addTo(layer);

    const osmWorkshopById = new Map<string, WorkshopWithMetrics>();
    workshops.forEach((ws) => {
      if (ws.id.startsWith('osm-')) {
        osmWorkshopById.set(ws.id, ws);
        return;
      }
      const isSelected = ws.id === selectedWorkshopId;
      const marker = L.marker([ws.location.lat, ws.location.lng], {
        icon: makeWorkshopIcon(ws.availability === 'available_24_7', isSelected, ws.verified),
        zIndexOffset: isSelected ? 400 : 100,
      });

      const title = language === 'ar' ? ws.nameAr : ws.nameEn;
      const distLabel = formatDistance(ws.distanceKm, distanceUnit);
      const priceLabel = formatMoney(ws.estimatedTotalUsd, currency);
      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '200px';
      popupEl.style.fontSize = '12px';

      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-weight:700;color:#F1F3F6;margin-bottom:4px;';
      titleEl.textContent = title;
      popupEl.appendChild(titleEl);

      const metaEl = document.createElement('div');
      metaEl.style.cssText = 'color:#A0A9B8;font-size:11px;margin-bottom:8px;';
      metaEl.textContent = `${distLabel} · ${ws.etaMinutes} ${copy.min} · ${priceLabel}`;
      popupEl.appendChild(metaEl);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = copy.requestNow;
      btn.style.cssText =
        'width:100%;padding:6px 10px;border-radius:6px;background:#F5B800;color:#0B0D10;font-weight:700;border:none;cursor:pointer;font-size:11px;';
      btn.addEventListener('click', () => onRequestWorkshop(ws));
      popupEl.appendChild(btn);

      marker.bindPopup(popupEl);
      marker.on('click', () => onSelectWorkshop(ws.id));
      marker.addTo(layer);
    });

    // Live nearby online drivers & mobile mechanics currently active
    if (showNearbyUnits) {
      nearbyUnits.forEach((unit) => {
        const marker = L.marker([unit.location.lat, unit.location.lng], {
          icon: makeLiveUnitIcon(unit.role),
          zIndexOffset: 240,
        });
        const badge =
          unit.role === 'mechanic'
            ? language === 'ar'
              ? 'فني متنقل متصل الآن'
              : 'Mobile Mechanic Online'
            : language === 'ar'
              ? 'سائق متواجد الآن'
              : 'Driver Active Nearby';
        const popupEl = document.createElement('div');
        popupEl.style.cssText = 'min-width:190px;font-size:12px;line-height:1.5;';

        const badgeEl = document.createElement('div');
        badgeEl.style.cssText = `font-weight:700;color:${unit.role === 'mechanic' ? '#4ADE80' : '#38BDF8'};`;
        badgeEl.textContent = badge;
        popupEl.appendChild(badgeEl);

        const nameEl = document.createElement('div');
        nameEl.style.cssText = 'font-weight:700;color:#FFFFFF;margin-top:2px;';
        nameEl.textContent = unit.name;
        popupEl.appendChild(nameEl);

        const vehEl = document.createElement('div');
        vehEl.style.cssText = 'color:#9AA4B5;font-size:11px;';
        vehEl.textContent = unit.vehicleLabel;
        popupEl.appendChild(vehEl);

        const statusEl = document.createElement('div');
        statusEl.style.cssText = 'color:#CBD5E1;font-size:11px;margin-top:3px;';
        statusEl.textContent = language === 'ar' ? unit.statusTextAr : unit.statusTextEn;
        popupEl.appendChild(statusEl);

        const callLink = document.createElement('a');
        callLink.href = `tel:${unit.phone}`;
        callLink.textContent = language === 'ar' ? 'اتصال مباشر' : 'Call Directly';
        callLink.style.cssText =
          'display:inline-block;margin-top:6px;padding:4px 8px;border-radius:6px;background:#F5B800;color:#0B0D10;font-weight:700;font-size:11px;text-decoration:none;';
        popupEl.appendChild(callLink);

        marker.bindPopup(popupEl);
        marker.addTo(layer);
      });
    }

    // Free OpenStreetMap Overpass API real repair/fuel spots
    if (showOsmSpots) {
      osmSpots.forEach((spot) => {
        const isSelected = spot.id === selectedWorkshopId;
        const linkedWs = osmWorkshopById.get(spot.id);
        const marker = L.marker([spot.location.lat, spot.location.lng], {
          icon: makeOsmSpotIcon(spot.kind, isSelected),
          zIndexOffset: isSelected ? 420 : 150,
        });

        const popupEl = document.createElement('div');
        popupEl.style.cssText = 'min-width:190px;font-size:12px;line-height:1.45;';

        const tagEl = document.createElement('div');
        tagEl.style.cssText = 'font-size:10px;color:#F5B800;font-weight:700;';
        tagEl.textContent = 'OpenStreetMap Live';
        popupEl.appendChild(tagEl);

        const nameEl = document.createElement('div');
        nameEl.style.cssText = 'font-weight:700;color:#FFFFFF;margin-top:2px;';
        nameEl.textContent = spot.name;
        popupEl.appendChild(nameEl);

        const kindEl = document.createElement('div');
        kindEl.style.cssText = 'color:#9AA4B5;font-size:11px;';
        kindEl.textContent =
          spot.kind === 'repair'
            ? language === 'ar'
              ? 'ورشة صيانة (OSM)'
              : 'Repair Shop (OSM)'
            : language === 'ar'
              ? 'محطة شاحنات (OSM)'
              : 'Truck Fuel Stop (OSM)';
        popupEl.appendChild(kindEl);

        if (linkedWs) {
          const metaEl = document.createElement('div');
          metaEl.style.cssText = 'color:#CBD5E1;font-size:11px;margin:4px 0 8px;';
          metaEl.textContent = `${formatDistance(linkedWs.distanceKm, distanceUnit)} · ${linkedWs.etaMinutes} ${copy.min}`;
          popupEl.appendChild(metaEl);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = copy.requestNow;
          btn.style.cssText =
            'width:100%;padding:6px 10px;border-radius:6px;background:#F5B800;color:#0B0D10;font-weight:700;border:none;cursor:pointer;font-size:11px;';
          btn.addEventListener('click', () => onRequestWorkshop(linkedWs));
          popupEl.appendChild(btn);
        }

        marker.bindPopup(popupEl);
        marker.on('click', () => onSelectWorkshop(spot.id));
        marker.addTo(layer);
        if (isSelected) {
          marker.openPopup();
        }
      });
    }
  }, [
    workshops,
    nearbyUnits,
    osmSpots,
    showNearbyUnits,
    showOsmSpots,
    driverLocation,
    selectedWorkshopId,
    language,
    distanceUnit,
    currency,
    copy.min,
    copy.requestNow,
    onSelectWorkshop,
    onRequestWorkshop,
  ]);

  // Draw live animated route polyline + moving mobile service truck
  useEffect(() => {
    const routeLayer = routeLayerRef.current;
    if (!routeLayer) return;
    routeLayer.clearLayers();

    if (!activeRequest || activeRequest.status === 'declined') return;

    const { workshopStartLocation, driverLocation: dst, progress } = activeRequest;
    const currentPos = interpolateLatLng(workshopStartLocation, dst, progress);

    // Remaining dashed route line
    L.polyline(
      [
        [currentPos.lat, currentPos.lng],
        [dst.lat, dst.lng],
      ],
      {
        color: '#F5B800',
        weight: 3.5,
        dashArray: '8 8',
        opacity: 0.9,
      }
    ).addTo(routeLayer);

    // Completed solid route trail
    L.polyline(
      [
        [workshopStartLocation.lat, workshopStartLocation.lng],
        [currentPos.lat, currentPos.lng],
      ],
      {
        color: '#22C55E',
        weight: 4,
        opacity: 0.85,
      }
    ).addTo(routeLayer);

    // Moving mobile recovery rig marker
    L.marker([currentPos.lat, currentPos.lng], {
      icon: makeServiceUnitIcon(),
      zIndexOffset: 600,
    })
      .bindPopup(
        `<div style="font-size:12px;">
          <strong style="color:#F5B800;">${language === 'ar' ? 'وحدة الإنقاذ المتنقلة' : 'Mobile Service Unit'}</strong>
          <div style="color:#CBD5E1;margin-top:2px;">${Math.round(progress * 100)}%</div>
        </div>`
      )
      .addTo(routeLayer);
  }, [activeRequest, language]);

  return (
    <div
      className="relative h-[400px] w-full overflow-hidden rounded-xl border border-[#282E3A] bg-[#0E1116] lg:h-[520px]"
      data-testid="global-map"
    >
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute top-3 right-3 z-[400]">
        <div className="rounded-lg border border-[#2B3342] bg-[#0D1015]/92 px-3 py-1 text-[11px] font-medium text-[#E2E8F0]">
          {language === 'ar' ? 'اضغط على الخريطة لتحديد موقعك' : 'Click map to move your pin'}
        </div>
      </div>
      <div className="pointer-events-none absolute right-3 bottom-6 left-3 z-[400] flex flex-wrap items-center justify-between gap-2">
        <div className="rounded-lg border border-[#2B3342] bg-[#0D1015]/92 px-3 py-1.5 font-mono text-[11px] text-[#CBD5E1] tabular-nums" dir="ltr">
          {Math.abs(driverLocation.lat).toFixed(4)}° {driverLocation.lat >= 0 ? 'N' : 'S'},{' '}
          {Math.abs(driverLocation.lng).toFixed(4)}° {driverLocation.lng >= 0 ? 'E' : 'W'}
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#2B3342] bg-[#0D1015]/92 px-3 py-1.5 text-[11px] text-[#CBD5E1]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#E02424]" />
            {language === 'ar' ? 'موقعك' : 'You'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F5B800]" />
            {language === 'ar' ? 'ورشة' : 'Workshop'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border border-[#38BDF8] bg-[#0F141C]" />
            {language === 'ar' ? 'متواجد الآن' : 'Active'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#C084FC]" />
            OSM
          </span>
        </div>
      </div>
    </div>
  );
}
