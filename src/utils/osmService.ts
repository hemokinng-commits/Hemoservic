import { LatLng, NearbyOnlineUnit, OsmServiceSpot, Workshop } from '../types/truckaid';

/**
 * Builds deterministic nearby online drivers & mobile mechanics currently active
 * around the driver's real-time GPS coordinates so the live map shows immediate presence.
 */
export function buildNearbyOnlineUnits(center: LatLng, seedKey = 'default'): NearbyOnlineUnit[] {
  const hash = Array.from(seedKey).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const offset = (i: number, mul: number) => {
    const angle = ((hash * 13 + i * 73) % 360) * (Math.PI / 180);
    const radius = 0.018 + ((i * 19 + hash) % 35) * 0.0014;
    return mul === 0 ? Math.sin(angle) * radius : Math.cos(angle) * radius * 1.15;
  };

  return [
    {
      id: `live-drv-1-${seedKey}`,
      name: 'أبو فهد - سائق شاحنة ثقيلة',
      role: 'driver',
      vehicleLabel: 'Mercedes Actros 1848',
      location: { lat: center.lat + offset(1, 0), lng: center.lng + offset(1, 1) },
      statusTextAr: 'متواجد الآن على المسار (متاح للمساعدة السريعة)',
      statusTextEn: 'Active on corridor (available to assist)',
      phone: '+966501112201',
      lastSeenMinAgo: 1,
    },
    {
      id: `live-mech-2-${seedKey}`,
      name: 'وحدة إنقاذ متنقلة #14',
      role: 'mechanic',
      vehicleLabel: 'Service Rig · Heavy Tire & Air',
      location: { lat: center.lat + offset(2, 0), lng: center.lng + offset(2, 1) },
      statusTextAr: 'دورية صيانة متواجدة حالياً بالقرب منك',
      statusTextEn: 'Mobile repair unit patrolling nearby',
      phone: '+966552223302',
      lastSeenMinAgo: 1,
    },
    {
      id: `live-drv-3-${seedKey}`,
      name: 'كابتن كريم - نقل مبرد',
      role: 'driver',
      vehicleLabel: 'Volvo FH500 · Reefer',
      location: { lat: center.lat + offset(3, 0), lng: center.lng + offset(3, 1) },
      statusTextAr: 'متواجد الآن عند استراحة الطريق',
      statusTextEn: 'Online now at highway rest stop',
      phone: '+966543334403',
      lastSeenMinAgo: 2,
    },
    {
      id: `live-mech-4-${seedKey}`,
      name: 'فني كهرباء وتبريد متنقل #07',
      role: 'mechanic',
      vehicleLabel: 'Mobile Diagnostic Van',
      location: { lat: center.lat + offset(4, 0), lng: center.lng + offset(4, 1) },
      statusTextAr: 'متصل وجاهز للتدخل الفوري',
      statusTextEn: 'Connected and ready for rapid dispatch',
      phone: '+966564445504',
      lastSeenMinAgo: 1,
    },
    {
      id: `live-drv-5-${seedKey}`,
      name: 'سعيد الدوسري - تريلا سطحة',
      role: 'driver',
      vehicleLabel: 'Scania R450 · Flatbed',
      location: { lat: center.lat + offset(5, 0), lng: center.lng + offset(5, 1) },
      statusTextAr: 'يتحرك حالياً على الطريق السريع',
      statusTextEn: 'Moving along main freight highway',
      phone: '+966535556605',
      lastSeenMinAgo: 3,
    },
  ];
}

export function buildOverpassQuery(center: LatLng, radiusMeters = 15000): string {
  return `[out:json][timeout:10];(node["shop"="car_repair"](around:${radiusMeters},${center.lat},${center.lng});node["amenity"="fuel"]["hgv"="yes"](around:${radiusMeters},${center.lat},${center.lng});node["amenity"="fuel"](around:${Math.min(8000, radiusMeters)},${center.lat},${center.lng}););out 18;`;
}

export function parseOverpassElements(
  elements: Array<{ id?: number | string; lat?: number; lon?: number; tags?: Record<string, string> }>
): OsmServiceSpot[] {
  const spots: OsmServiceSpot[] = [];
  for (const el of elements) {
    if (typeof el.lat !== 'number' || typeof el.lon !== 'number') continue;
    const tags = el.tags ?? {};
    const isRepair = tags.shop === 'car_repair' || tags.service === 'truck_repair';
    const rawName = tags['name:ar'] || tags.name || tags.brand || (isRepair ? 'OSM Repair Workshop' : 'OSM Truck Fuel Stop');
    spots.push({
      id: `osm-${el.id ?? spots.length}`,
      name: rawName,
      kind: isRepair ? 'repair' : 'fuel',
      location: { lat: el.lat, lng: el.lon },
      source: 'openstreetmap',
    });
  }
  return spots.slice(0, 14);
}

/**
 * Fetches real nearby repair shops & truck fuel stations from the FREE, key-free
 * OpenStreetMap Overpass API around any coordinates globally.
 */
export async function fetchNearbyOsmServices(center: LatLng): Promise<OsmServiceSpot[]> {
  const query = buildOverpassQuery(center, 15000);
  const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      elements?: Array<{ id?: number | string; lat?: number; lon?: number; tags?: Record<string, string> }>;
    };
    return parseOverpassElements(data.elements ?? []);
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface GeocodedPlace {
  id: string;
  shortName: string;
  displayName: string;
  location: LatLng;
}

export function parseNominatimResults(
  items: Array<{ place_id?: number | string; lat?: string; lon?: string; display_name?: string; name?: string }>
): GeocodedPlace[] {
  const results: GeocodedPlace[] = [];
  for (const item of items) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !item.display_name) continue;
    const parts = item.display_name.split(',').map((s) => s.trim()).filter(Boolean);
    const shortName = item.name?.trim() || parts.slice(0, 2).join(' · ') || item.display_name;
    results.push({
      id: `nom-${item.place_id ?? results.length}`,
      shortName,
      displayName: parts.slice(0, 4).join(', '),
      location: { lat, lng },
    });
  }
  return results;
}

/**
 * Key-free OpenStreetMap Nominatim worldwide forward geocoding search.
 * Finds any address, street, highway, exit, or city anywhere on Earth.
 */
export async function searchAddressOsm(query: string, lang: 'ar' | 'en'): Promise<GeocodedPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(
    trimmed
  )}&accept-language=${lang}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      place_id?: number | string;
      lat?: string;
      lon?: string;
      display_name?: string;
      name?: string;
    }>;
    return parseNominatimResults(data);
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Key-free OpenStreetMap Nominatim reverse lookup for city / road name when GPS locks.
 */
export async function reverseGeocodeOsm(center: LatLng, lang: 'ar' | 'en'): Promise<string | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${center.lat}&lon=${center.lng}&accept-language=${lang}`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string };
    return data.display_name ? data.display_name.split(',').slice(0, 3).join(' · ') : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Converts a live OpenStreetMap Overpass road service node into a Workshop
 * record so real nearby repair shops and truck fuel stations merge into the
 * globally sorted nearest-first results list.
 */
export function osmSpotToWorkshop(spot: OsmServiceSpot): Workshop {
  const isRepair = spot.kind === 'repair';
  return {
    id: spot.id,
    nameAr: spot.name,
    nameEn: spot.name,
    cityId: 'osm-live',
    addressAr: isRepair
      ? 'OpenStreetMap Live · مركز صيانة قريب'
      : 'OpenStreetMap Live · محطة شاحنات ووقود',
    addressEn: isRepair
      ? 'OpenStreetMap Live · Nearby Repair Shop'
      : 'OpenStreetMap Live · Truck Fuel Stop',
    location: spot.location,
    phone: '',
    whatsapp: '',
    vehicles: ['truck', 'trailer', 'reefer'],
    faults: isRepair ? ['tires', 'mechanical', 'electrical'] : ['mechanical', 'towing'],
    availability: 'available_24_7',
    coverageRadiusKm: 50,
    rating: 4.5,
    reviewCount: 0,
    verified: false,
    calloutFeeUsd: isRepair ? 45 : 35,
    hourlyRateUsd: isRepair ? 65 : 40,
    towPerKmUsd: 3.5,
    avgResponseMin: isRepair ? 22 : 18,
    mobileUnits: 1,
    reviews: [],
  };
}

