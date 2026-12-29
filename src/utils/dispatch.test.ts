import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineKm,
  convertDistance,
  formatDistance,
  formatMoney,
  estimateEtaMinutes,
  estimateServicePricing,
  filterAndSortWorkshops,
  findNearestSosWorkshop,
  interpolateLatLng,
} from './dispatch';
import { INITIAL_WORKSHOPS } from '../data/cities';
import { generateBashBootstrapScript, generateNodeBootstrapScript } from './projectExport';
import {
  buildNearbyOnlineUnits,
  buildOverpassQuery,
  osmSpotToWorkshop,
  parseNominatimResults,
  parseOverpassElements,
} from './osmService';
import {
  dbRowToRequest,
  dbRowToWorkshop,
  requestToDbRow,
  workshopToDbRow,
} from '../lib/supabaseService';

test('haversineKm computes accurate distance between Riyadh and Dubai', () => {
  const riyadh = { lat: 24.7136, lng: 46.6753 };
  const dubai = { lat: 25.2048, lng: 55.2708 };
  const dist = haversineKm(riyadh, dubai);
  assert.ok(dist > 850 && dist < 890, `expected ~870km, got ${dist}`);
});

test('distance and currency formatting match requested unit', () => {
  assert.ok(Math.abs(convertDistance(100, 'mi') - 62.1371) < 0.01);
  assert.equal(formatDistance(10, 'km'), '10.0 km');
  assert.equal(formatDistance(10, 'mi'), '6.2 mi');
  assert.equal(formatMoney(100, 'USD'), '$100');
  assert.equal(formatMoney(100, 'SAR'), '375 SAR');
});

test('estimateEtaMinutes and pricing apply towing surcharge correctly', () => {
  assert.ok(estimateEtaMinutes(31, 8, 62) === 38);
  const sample = { calloutFeeUsd: 50, hourlyRateUsd: 70, towPerKmUsd: 4 };
  const tirePrice = estimateServicePricing(sample, 10, 'tires');
  assert.equal(tirePrice.totalUsd, 120);
  const towPrice = estimateServicePricing(sample, 20, 'towing');
  assert.equal(towPrice.totalUsd, 170);
});

test('filterAndSortWorkshops prioritizes available 24/7 nearest workshops', () => {
  const center = { lat: 24.7136, lng: 46.6753 };
  const reefer = filterAndSortWorkshops(
    INITIAL_WORKSHOPS,
    center,
    { vehicleType: 'reefer', faultType: 'cooling', availableOnly: true, searchQuery: '' },
    'riyadh'
  );
  assert.ok(reefer.length >= 1);
  assert.equal(reefer[0].id, 'ws-ruh-2');
});

test('findNearestSosWorkshop returns nearest available match', () => {
  const center = { lat: 25.1048, lng: 55.2008 };
  const nearest = findNearestSosWorkshop(INITIAL_WORKSHOPS, center, 'truck', 'tires', 'dubai');
  assert.ok(nearest !== null);
  assert.equal(nearest?.availability, 'available_24_7');
});

test('interpolateLatLng clamps progress between 0 and 1', () => {
  const a = { lat: 0, lng: 0 };
  const b = { lat: 10, lng: 20 };
  assert.deepEqual(interpolateLatLng(a, b, 0.5), { lat: 5, lng: 10 });
  assert.deepEqual(interpolateLatLng(a, b, 2), b);
  assert.deepEqual(interpolateLatLng(a, b, -1), a);
});

test('project export scripts contain PostGIS schema, hemoservice brand, and API routes', () => {
  const bash = generateBashBootstrapScript();
  const node = generateNodeBootstrapScript();
  assert.ok(bash.includes('GEOGRAPHY(POINT, 4326)'));
  assert.ok(bash.includes('hemoservice'));
  assert.ok(node.includes('find_nearby_workshops'));
  assert.ok(node.includes('stripe'));
});

test('buildNearbyOnlineUnits returns nearby drivers and mobile mechanics', () => {
  const center = { lat: 24.7136, lng: 46.6753 };
  const units = buildNearbyOnlineUnits(center, 'riyadh');
  assert.equal(units.length, 5);
  assert.ok(units.some((u) => u.role === 'driver'));
  assert.ok(units.some((u) => u.role === 'mechanic'));
  for (const unit of units) {
    assert.ok(haversineKm(center, unit.location) < 25);
  }
});

test('buildOverpassQuery and parseOverpassElements handle OSM repair & fuel nodes', () => {
  const q = buildOverpassQuery({ lat: 24.71, lng: 46.67 }, 15000);
  assert.ok(q.includes('shop'));
  assert.ok(q.includes('24.71,46.67'));
  const parsed = parseOverpassElements([
    { id: 1, lat: 24.72, lon: 46.68, tags: { shop: 'car_repair', name: 'Al-Noor Truck Repair' } },
    { id: 2, lat: 24.73, lon: 46.69, tags: { amenity: 'fuel', brand: 'SASCO' } },
    { id: 3, tags: { name: 'missing coords' } },
  ]);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].kind, 'repair');
  assert.equal(parsed[1].kind, 'fuel');
});

test('parseNominatimResults parses global addresses and filters invalid entries', () => {
  const results = parseNominatimResults([
    {
      place_id: 101,
      lat: '25.0805',
      lon: '55.1403',
      name: 'Dubai Marina',
      display_name: 'Dubai Marina, Marsa Dubai, Dubai, United Arab Emirates',
    },
    {
      place_id: 102,
      lat: 'bad',
      lon: '55.14',
      display_name: 'Invalid',
    },
  ]);
  assert.equal(results.length, 1);
  assert.equal(results[0].shortName, 'Dubai Marina');
  assert.deepEqual(results[0].location, { lat: 25.0805, lng: 55.1403 });
});

test('global filterAndSortWorkshops sorts strictly nearest-first without cityId', () => {
  const dubaiDriver = { lat: 25.2048, lng: 55.2708 };
  const sorted = filterAndSortWorkshops(INITIAL_WORKSHOPS, dubaiDriver, {
    vehicleType: 'all',
    faultType: 'all',
    availableOnly: false,
    searchQuery: '',
  });
  assert.ok(sorted.length === INITIAL_WORKSHOPS.length);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(
      sorted[i].distanceKm >= sorted[i - 1].distanceKm - 0.06,
      `expected monotonic distance order at ${i}`
    );
  }
  assert.equal(sorted[0].cityId, 'dubai');
});

test('osmSpotToWorkshop converts live Overpass spots and merges nearest-first', () => {
  const londonDriver = { lat: 51.5074, lng: -0.1278 };
  const liveSpot = osmSpotToWorkshop({
    id: 'osm-999',
    name: 'M25 Express Truck Repair',
    kind: 'repair',
    location: { lat: 51.5084, lng: -0.1268 },
    source: 'openstreetmap',
  });
  const merged = filterAndSortWorkshops(
    [...INITIAL_WORKSHOPS, liveSpot],
    londonDriver,
    { vehicleType: 'all', faultType: 'all', availableOnly: false, searchQuery: '' }
  );
  assert.equal(merged[0].id, 'osm-999');
  assert.ok(merged[0].distanceKm < 0.5);
});

test('Supabase mappers round-trip workshops and handle OSM live requests', () => {
  const sampleWs = INITIAL_WORKSHOPS[0];
  const wsRow = workshopToDbRow(sampleWs, 'user-1');
  assert.equal(wsRow.owner_id, 'user-1');
  assert.equal(wsRow.lat, sampleWs.location.lat);
  const wsBack = dbRowToWorkshop(wsRow);
  assert.equal(wsBack.id, sampleWs.id);
  assert.deepEqual(wsBack.location, sampleWs.location);

  const reqRow = requestToDbRow(
    {
      id: 'TA-101',
      workshopId: 'osm-555',
      workshopNameAr: 'ورشة OSM',
      workshopNameEn: 'OSM Shop',
      cityId: 'osm-live',
      driverName: 'Driver',
      driverPhone: '+966500000000',
      vehicleType: 'truck',
      vehicleModel: 'Actros',
      faultType: 'tires',
      description: 'Flat tire',
      highwayNote: 'Highway 40',
      driverLocation: { lat: 24.7, lng: 46.6 },
      workshopStartLocation: { lat: 24.72, lng: 46.62 },
      distanceKm: 3.1,
      etaMinutes: 11,
      estimatedTotalUsd: 110,
      calloutFeeUsd: 45,
      paymentMethod: 'direct',
      paymentStatus: 'pay_on_site',
      status: 'en_route',
      createdAt: '2026-12-29T00:00:00.000Z',
      progress: 0.2,
      isSos: true,
      messages: [],
    },
    'drv-uuid'
  );
  assert.equal(reqRow.workshop_id, null);
  assert.equal(reqRow.driver_id, 'drv-uuid');
  const reqBack = dbRowToRequest(reqRow);
  assert.equal(reqBack.workshopId, 'osm-live');
  assert.equal(reqBack.isSos, true);
});


