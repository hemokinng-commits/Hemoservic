import {
  CurrencyCode,
  DistanceUnit,
  FaultType,
  FilterState,
  LatLng,
  Workshop,
  WorkshopWithMetrics,
} from '../types/truckaid';

const EARTH_RADIUS_KM = 6371;

export const CURRENCY_RATES: Record<CurrencyCode, { rate: number; symbol: string }> = {
  USD: { rate: 1, symbol: '$' },
  SAR: { rate: 3.75, symbol: 'SAR ' },
  EUR: { rate: 0.92, symbol: '€' },
  GBP: { rate: 0.79, symbol: '£' },
};

const FAULT_DURATION_HOURS: Record<FaultType | 'all', number> = {
  all: 1.0,
  tires: 1.0,
  electrical: 1.25,
  mechanical: 2.0,
  cooling: 1.5,
  towing: 1.0,
};

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function convertDistance(km: number, unit: DistanceUnit): number {
  return unit === 'mi' ? km * 0.621371 : km;
}

export function formatDistance(km: number, unit: DistanceUnit): string {
  const value = convertDistance(km, unit);
  return `${value.toFixed(1)} ${unit === 'mi' ? 'mi' : 'km'}`;
}

export function convertCurrency(amountUsd: number, currency: CurrencyCode): number {
  return amountUsd * CURRENCY_RATES[currency].rate;
}

export function formatMoney(amountUsd: number, currency: CurrencyCode): string {
  const converted = Math.round(convertCurrency(amountUsd, currency));
  const { symbol } = CURRENCY_RATES[currency];
  if (currency === 'SAR') {
    return `${converted.toLocaleString('en-US')} ${symbol.trim()}`;
  }
  return `${symbol}${converted.toLocaleString('en-US')}`;
}

export function estimateEtaMinutes(distanceKm: number, basePrepMin = 8, avgSpeedKmh = 62): number {
  const driveMin = (Math.max(0.5, distanceKm) / avgSpeedKmh) * 60;
  return Math.max(8, Math.round(basePrepMin + driveMin));
}

export function estimateServicePricing(
  workshop: Pick<Workshop, 'calloutFeeUsd' | 'hourlyRateUsd' | 'towPerKmUsd'>,
  distanceKm: number,
  faultType: FaultType | 'all' = 'all'
): { calloutUsd: number; serviceUsd: number; totalUsd: number } {
  const calloutUsd = workshop.calloutFeeUsd;
  const serviceUsd =
    faultType === 'towing'
      ? Math.max(45, distanceKm * workshop.towPerKmUsd + 40)
      : workshop.hourlyRateUsd * FAULT_DURATION_HOURS[faultType];

  return {
    calloutUsd: Math.round(calloutUsd),
    serviceUsd: Math.round(serviceUsd),
    totalUsd: Math.round(calloutUsd + serviceUsd),
  };
}

export function filterAndSortWorkshops(
  workshops: Workshop[],
  driverLocation: LatLng,
  filters: FilterState,
  cityId?: string
): WorkshopWithMetrics[] {
  const q = filters.searchQuery.trim().toLowerCase();

  return workshops
    .filter((ws) => {
      if (cityId && !q && ws.cityId !== cityId) return false;
      if (filters.availableOnly && ws.availability !== 'available_24_7') return false;
      if (filters.vehicleType !== 'all' && !ws.vehicles.includes(filters.vehicleType)) return false;
      if (filters.faultType !== 'all' && !ws.faults.includes(filters.faultType)) return false;
      if (q) {
        const hay = `${ws.nameAr} ${ws.nameEn} ${ws.addressAr} ${ws.addressEn} ${ws.cityId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((ws) => {
      const distanceKm = haversineKm(driverLocation, ws.location);
      const etaMinutes = estimateEtaMinutes(distanceKm, ws.availability === 'busy' ? 18 : 8);
      const pricing = estimateServicePricing(ws, distanceKm, filters.faultType);
      return {
        ...ws,
        distanceKm,
        etaMinutes,
        estimatedTotalUsd: pricing.totalUsd,
      };
    })
    .sort((a, b) => {
      if (!cityId) {
        if (Math.abs(a.distanceKm - b.distanceKm) > 0.05) {
          return a.distanceKm - b.distanceKm;
        }
      }
      const availScore = (status: Workshop['availability']) =>
        status === 'available_24_7' ? 0 : status === 'busy' ? 1 : 2;
      const diff = availScore(a.availability) - availScore(b.availability);
      if (diff !== 0) return diff;
      return a.distanceKm - b.distanceKm;
    });
}

export function findNearestSosWorkshop(
  workshops: Workshop[],
  driverLocation: LatLng,
  vehicleType: FilterState['vehicleType'],
  faultType: FilterState['faultType'],
  cityId?: string
): WorkshopWithMetrics | null {
  const strict = filterAndSortWorkshops(
    workshops,
    driverLocation,
    { vehicleType, faultType, availableOnly: true, searchQuery: '' },
    cityId
  );
  if (strict.length > 0 && (cityId || strict[0].distanceKm <= 150)) {
    return strict[0];
  }

  const relaxed = filterAndSortWorkshops(
    workshops,
    driverLocation,
    { vehicleType, faultType, availableOnly: false, searchQuery: '' },
    cityId
  );
  if (relaxed.length > 0 && (cityId || relaxed[0].distanceKm <= 150)) {
    return relaxed[0];
  }

  if (strict.length > 0) return strict[0];

  const globalFallback = filterAndSortWorkshops(workshops, driverLocation, {
    vehicleType: 'all',
    faultType: 'all',
    availableOnly: false,
    searchQuery: '',
  });
  return globalFallback[0] ?? null;
}

export function interpolateLatLng(start: LatLng, end: LatLng, progress: number): LatLng {
  const t = Math.max(0, Math.min(1, progress));
  return {
    lat: start.lat + (end.lat - start.lat) * t,
    lng: start.lng + (end.lng - start.lng) * t,
  };
}
