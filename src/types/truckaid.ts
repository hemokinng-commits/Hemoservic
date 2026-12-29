export type Language = 'ar' | 'en';
export type DistanceUnit = 'km' | 'mi';
export type CurrencyCode = 'USD' | 'SAR' | 'EUR' | 'GBP';

export type VehicleType = 'truck' | 'trailer' | 'reefer';
export type FaultType = 'tires' | 'mechanical' | 'electrical' | 'towing' | 'cooling';

export type AvailabilityStatus = 'available_24_7' | 'busy' | 'offline';
export type PaymentMethod = 'stripe' | 'direct';
export type RequestStatus = 'received' | 'en_route' | 'on_site' | 'completed' | 'declined';

export type ActiveTab = 'dispatch' | 'rig3d' | 'workshop' | 'dispatcher';

export type UserRole = 'driver' | 'workshop' | 'dispatch';

export interface AuthSession {
  role: UserRole;
  name: string;
  identifier: string; // email or phone
  vehiclePlate?: string;
  workshopId?: string;
  loggedInAt: string;
}

export interface NearbyOnlineUnit {
  id: string;
  name: string;
  role: 'driver' | 'mechanic';
  vehicleLabel: string;
  location: LatLng;
  statusTextAr: string;
  statusTextEn: string;
  phone: string;
  lastSeenMinAgo: number;
}

export interface OsmServiceSpot {
  id: string;
  name: string;
  kind: 'repair' | 'fuel' | 'towing';
  location: LatLng;
  source: 'openstreetmap';
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GlobalCity {
  id: string;
  nameAr: string;
  nameEn: string;
  countryAr: string;
  countryEn: string;
  highwayAr: string;
  highwayEn: string;
  center: LatLng;
  zoom: number;
  defaultCurrency: CurrencyCode;
}

export interface WorkshopReview {
  id: string;
  driverName: string;
  vehicleLabel: string;
  rating: number;
  comment: string;
  date: string;
}

export interface Workshop {
  id: string;
  cityId: string;
  nameAr: string;
  nameEn: string;
  location: LatLng;
  addressAr: string;
  addressEn: string;
  phone: string;
  whatsapp: string;
  verified: boolean;
  availability: AvailabilityStatus;
  coverageRadiusKm: number;
  vehicles: VehicleType[];
  faults: FaultType[];
  rating: number;
  reviewCount: number;
  calloutFeeUsd: number;
  hourlyRateUsd: number;
  towPerKmUsd: number;
  avgResponseMin: number;
  mobileUnits: number;
  reviews: WorkshopReview[];
}

export interface WorkshopWithMetrics extends Workshop {
  distanceKm: number;
  etaMinutes: number;
  estimatedTotalUsd: number;
}

export interface ChatMessage {
  id: string;
  sender: 'driver' | 'workshop';
  text: string;
  timestamp: string;
  attachmentName?: string;
}

export interface ServiceRequest {
  id: string;
  workshopId: string;
  workshopNameAr: string;
  workshopNameEn: string;
  cityId: string;
  driverName: string;
  driverPhone: string;
  vehicleType: VehicleType;
  vehicleModel: string;
  faultType: FaultType;
  description: string;
  highwayNote: string;
  driverLocation: LatLng;
  workshopStartLocation: LatLng;
  distanceKm: number;
  etaMinutes: number;
  estimatedTotalUsd: number;
  calloutFeeUsd: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid_stripe' | 'pay_on_site';
  status: RequestStatus;
  createdAt: string;
  mediaPreview?: string;
  mediaName?: string;
  progress: number; // 0..1 live movement along route
  rated?: boolean;
  isSos: boolean;
  messages: ChatMessage[];
}

export interface FilterState {
  vehicleType: VehicleType | 'all';
  faultType: FaultType | 'all';
  availableOnly: boolean;
  searchQuery: string;
}
