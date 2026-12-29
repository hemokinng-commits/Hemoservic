import {
  AuthSession,
  ChatMessage,
  FaultType,
  PaymentMethod,
  RequestStatus,
  ServiceRequest,
  UserRole,
  VehicleType,
  Workshop,
  WorkshopReview,
} from '../types/truckaid';
import { isSupabaseConfigured, supabase } from './supabase';

export type SupabaseLoadStatus = 'ok' | 'unconfigured' | 'schema_missing' | 'error';

export interface ProfileDbRow {
  id: string;
  role: UserRole;
  full_name: string;
  identifier: string;
  vehicle_plate: string | null;
  workshop_id: string | null;
  created_at?: string;
}

export interface WorkshopDbRow {
  id: string;
  owner_id?: string | null;
  city_id: string;
  name_ar: string;
  name_en: string;
  lat: number;
  lng: number;
  address_ar: string;
  address_en: string;
  phone: string;
  whatsapp: string;
  verified: boolean;
  availability: Workshop['availability'];
  coverage_radius_km: number;
  vehicles: VehicleType[];
  faults: FaultType[];
  rating: number | string;
  review_count: number;
  callout_fee_usd: number | string;
  hourly_rate_usd: number | string;
  tow_per_km_usd: number | string;
  avg_response_min: number;
  mobile_units: number;
  reviews: WorkshopReview[] | null;
}

export interface RequestDbRow {
  id: string;
  driver_id?: string | null;
  workshop_id: string | null;
  workshop_name_ar: string;
  workshop_name_en: string;
  city_id: string;
  driver_name: string;
  driver_phone: string;
  vehicle_type: VehicleType;
  vehicle_model: string;
  fault_type: FaultType;
  description: string;
  highway_note: string;
  driver_lat: number;
  driver_lng: number;
  workshop_start_lat: number;
  workshop_start_lng: number;
  distance_km: number;
  eta_minutes: number;
  estimated_total_usd: number | string;
  callout_fee_usd: number | string;
  payment_method: PaymentMethod;
  payment_status: ServiceRequest['paymentStatus'];
  status: RequestStatus;
  media_preview: string | null;
  media_name: string | null;
  progress: number;
  rated: boolean;
  is_sos: boolean;
  messages: ChatMessage[] | null;
  created_at: string;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    Boolean(error.message && /does not exist|schema cache/i.test(error.message))
  );
}

/**
 * Pure mapper: converts domain Workshop to Supabase workshops row.
 */
export function workshopToDbRow(ws: Workshop, ownerId?: string | null): WorkshopDbRow {
  return {
    id: ws.id,
    owner_id: ownerId ?? null,
    city_id: ws.cityId,
    name_ar: ws.nameAr,
    name_en: ws.nameEn,
    lat: ws.location.lat,
    lng: ws.location.lng,
    address_ar: ws.addressAr,
    address_en: ws.addressEn,
    phone: ws.phone,
    whatsapp: ws.whatsapp,
    verified: ws.verified,
    availability: ws.availability,
    coverage_radius_km: ws.coverageRadiusKm,
    vehicles: ws.vehicles,
    faults: ws.faults,
    rating: ws.rating,
    review_count: ws.reviewCount,
    callout_fee_usd: ws.calloutFeeUsd,
    hourly_rate_usd: ws.hourlyRateUsd,
    tow_per_km_usd: ws.towPerKmUsd,
    avg_response_min: ws.avgResponseMin,
    mobile_units: ws.mobileUnits,
    reviews: ws.reviews,
  };
}

/**
 * Pure mapper: converts Supabase workshops row to domain Workshop.
 */
export function dbRowToWorkshop(row: WorkshopDbRow): Workshop {
  return {
    id: row.id,
    cityId: row.city_id,
    nameAr: row.name_ar,
    nameEn: row.name_en,
    location: { lat: Number(row.lat), lng: Number(row.lng) },
    addressAr: row.address_ar,
    addressEn: row.address_en,
    phone: row.phone,
    whatsapp: row.whatsapp,
    verified: Boolean(row.verified),
    availability: row.availability,
    coverageRadiusKm: Number(row.coverage_radius_km),
    vehicles: Array.isArray(row.vehicles) ? row.vehicles : ['truck'],
    faults: Array.isArray(row.faults) ? row.faults : ['tires'],
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    calloutFeeUsd: Number(row.callout_fee_usd),
    hourlyRateUsd: Number(row.hourly_rate_usd),
    towPerKmUsd: Number(row.tow_per_km_usd),
    avgResponseMin: Number(row.avg_response_min),
    mobileUnits: Number(row.mobile_units),
    reviews: Array.isArray(row.reviews) ? row.reviews : [],
  };
}

/**
 * Pure mapper: converts domain ServiceRequest to Supabase requests row.
 * Note: OSM live spots don't exist in public.workshops, so workshop_id is set
 * to null in DB while keeping workshop_name_ar/en intact.
 */
export function requestToDbRow(req: ServiceRequest, driverId?: string | null): RequestDbRow {
  return {
    id: req.id,
    driver_id: driverId ?? null,
    workshop_id: req.workshopId.startsWith('osm-') ? null : req.workshopId,
    workshop_name_ar: req.workshopNameAr,
    workshop_name_en: req.workshopNameEn,
    city_id: req.cityId,
    driver_name: req.driverName,
    driver_phone: req.driverPhone,
    vehicle_type: req.vehicleType,
    vehicle_model: req.vehicleModel,
    fault_type: req.faultType,
    description: req.description,
    highway_note: req.highwayNote,
    driver_lat: req.driverLocation.lat,
    driver_lng: req.driverLocation.lng,
    workshop_start_lat: req.workshopStartLocation.lat,
    workshop_start_lng: req.workshopStartLocation.lng,
    distance_km: req.distanceKm,
    eta_minutes: req.etaMinutes,
    estimated_total_usd: req.estimatedTotalUsd,
    callout_fee_usd: req.calloutFeeUsd,
    payment_method: req.paymentMethod,
    payment_status: req.paymentStatus,
    status: req.status,
    media_preview: req.mediaPreview ?? null,
    media_name: req.mediaName ?? null,
    progress: req.progress,
    rated: Boolean(req.rated),
    is_sos: Boolean(req.isSos),
    messages: req.messages,
    created_at: req.createdAt,
  };
}

/**
 * Pure mapper: converts Supabase requests row to domain ServiceRequest.
 */
export function dbRowToRequest(row: RequestDbRow): ServiceRequest {
  return {
    id: row.id,
    workshopId: row.workshop_id ?? 'osm-live',
    workshopNameAr: row.workshop_name_ar,
    workshopNameEn: row.workshop_name_en,
    cityId: row.city_id,
    driverName: row.driver_name,
    driverPhone: row.driver_phone,
    vehicleType: row.vehicle_type,
    vehicleModel: row.vehicle_model,
    faultType: row.fault_type,
    description: row.description,
    highwayNote: row.highway_note,
    driverLocation: { lat: Number(row.driver_lat), lng: Number(row.driver_lng) },
    workshopStartLocation: {
      lat: Number(row.workshop_start_lat),
      lng: Number(row.workshop_start_lng),
    },
    distanceKm: Number(row.distance_km),
    etaMinutes: Number(row.eta_minutes),
    estimatedTotalUsd: Number(row.estimated_total_usd),
    calloutFeeUsd: Number(row.callout_fee_usd),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    status: row.status,
    createdAt: row.created_at,
    mediaPreview: row.media_preview ?? undefined,
    mediaName: row.media_name ?? undefined,
    progress: Number(row.progress),
    rated: Boolean(row.rated),
    isSos: Boolean(row.is_sos),
    messages: Array.isArray(row.messages) ? row.messages : [],
  };
}

export function profileRowToSession(row: ProfileDbRow): AuthSession {
  return {
    role: row.role,
    name: row.full_name,
    identifier: row.identifier,
    vehiclePlate: row.vehicle_plate ?? undefined,
    workshopId: row.workshop_id ?? undefined,
    loggedInAt: row.created_at ?? new Date().toISOString(),
  };
}

export async function fetchWorkshopsFromSupabase(): Promise<{
  status: SupabaseLoadStatus;
  data: Workshop[];
  errorMessage?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { status: 'unconfigured', data: [] };
  }
  const { data, error } = await supabase
    .from('workshops')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return {
      status: isMissingTableError(error) ? 'schema_missing' : 'error',
      data: [],
      errorMessage: error.message,
    };
  }
  return {
    status: 'ok',
    data: ((data ?? []) as WorkshopDbRow[]).map(dbRowToWorkshop),
  };
}

export async function upsertWorkshopInSupabase(
  ws: Workshop,
  ownerId?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase
    .from('workshops')
    .upsert(workshopToDbRow(ws, ownerId), { onConflict: 'id' });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function updateWorkshopInSupabase(
  id: string,
  patch: Partial<Workshop>
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const dbPatch: Record<string, unknown> = {};
  if (patch.availability !== undefined) dbPatch.availability = patch.availability;
  if (patch.coverageRadiusKm !== undefined) dbPatch.coverage_radius_km = patch.coverageRadiusKm;
  if (patch.rating !== undefined) dbPatch.rating = patch.rating;
  if (patch.reviewCount !== undefined) dbPatch.review_count = patch.reviewCount;
  if (patch.reviews !== undefined) dbPatch.reviews = patch.reviews;
  if (patch.calloutFeeUsd !== undefined) dbPatch.callout_fee_usd = patch.calloutFeeUsd;
  if (patch.hourlyRateUsd !== undefined) dbPatch.hourly_rate_usd = patch.hourlyRateUsd;
  if (patch.towPerKmUsd !== undefined) dbPatch.tow_per_km_usd = patch.towPerKmUsd;
  if (Object.keys(dbPatch).length === 0) return { ok: true };

  const { error } = await supabase.from('workshops').update(dbPatch).eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function fetchRequestsFromSupabase(): Promise<{
  status: SupabaseLoadStatus;
  data: ServiceRequest[];
  errorMessage?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { status: 'unconfigured', data: [] };
  }
  const { data, error } = await supabase
    .from('requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return {
      status: isMissingTableError(error) ? 'schema_missing' : 'error',
      data: [],
      errorMessage: error.message,
    };
  }
  return {
    status: 'ok',
    data: ((data ?? []) as RequestDbRow[]).map(dbRowToRequest),
  };
}

export async function insertRequestInSupabase(
  req: ServiceRequest,
  driverId?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase.from('requests').insert(requestToDbRow(req, driverId));
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function updateRequestInSupabase(
  id: string,
  patch: Partial<ServiceRequest>
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const dbPatch: Record<string, unknown> = {};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.progress !== undefined) dbPatch.progress = patch.progress;
  if (patch.rated !== undefined) dbPatch.rated = patch.rated;
  if (patch.messages !== undefined) dbPatch.messages = patch.messages;
  if (patch.workshopId !== undefined) {
    dbPatch.workshop_id = patch.workshopId.startsWith('osm-') ? null : patch.workshopId;
  }
  if (patch.workshopNameAr !== undefined) dbPatch.workshop_name_ar = patch.workshopNameAr;
  if (patch.workshopNameEn !== undefined) dbPatch.workshop_name_en = patch.workshopNameEn;
  if (patch.workshopStartLocation !== undefined) {
    dbPatch.workshop_start_lat = patch.workshopStartLocation.lat;
    dbPatch.workshop_start_lng = patch.workshopStartLocation.lng;
  }
  if (Object.keys(dbPatch).length === 0) return { ok: true };

  const { error } = await supabase.from('requests').update(dbPatch).eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function fetchCurrentProfileFromSupabase(userId: string): Promise<AuthSession | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return profileRowToSession(data as ProfileDbRow);
}

export async function upsertProfileInSupabase(
  userId: string,
  profile: Omit<ProfileDbRow, 'id' | 'created_at'>
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId, ...profile }, { onConflict: 'id' });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export function subscribeToHemoserviceRealtime(handlers: {
  onWorkshopsChanged: () => void;
  onRequestsChanged: () => void;
}): () => void {
  if (!supabase) return () => {};
  const channel = supabase
    .channel('hemoservice-live-db')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'workshops' },
      () => handlers.onWorkshopsChanged()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'requests' },
      () => handlers.onRequestsChanged()
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
