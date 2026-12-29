export interface ExportedFile {
  path: string;
  language: 'sql' | 'ts' | 'tsx' | 'json' | 'yaml' | 'md' | 'env';
  descriptionAr: string;
  descriptionEn: string;
  content: string;
}

export const EXPORTED_PROJECT_FILES: ExportedFile[] = [
  {
    path: 'docker-compose.yml',
    language: 'yaml',
    descriptionAr: 'تشغيل قاعدة بيانات PostgreSQL + PostGIS جاهزة للاستعلامات الجغرافية العالمية.',
    descriptionEn: 'Runs PostgreSQL 16 with PostGIS enabled for global spatial queries.',
    content: `services:
  postgis:
    image: postgis/postgis:16-3.4
    container_name: hemoservice-postgis
    restart: unless-stopped
    environment:
      POSTGRES_USER: hemoservice
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-change_me_strong_password}
      POSTGRES_DB: hemoservice_global
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./db/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro

volumes:
  pgdata:
`,
  },
  {
    path: 'db/schema.sql',
    language: 'sql',
    descriptionAr: 'مخطط قاعدة البيانات مع فهارس GIST الجغرافية (GEOGRAPHY Point 4326) ودالة البحث عن أقرب ورشة.',
    descriptionEn: 'PostgreSQL + PostGIS schema with GIST spatial indexing and nearest-workshop query function.',
    content: `-- TruckAid Global: PostgreSQL + PostGIS Schema
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE vehicle_kind AS ENUM ('truck', 'trailer', 'reefer');
CREATE TYPE fault_kind AS ENUM ('tires', 'mechanical', 'electrical', 'towing', 'cooling');
CREATE TYPE workshop_availability AS ENUM ('available_24_7', 'busy', 'offline');
CREATE TYPE request_status AS ENUM ('received', 'en_route', 'on_site', 'completed', 'declined');
CREATE TYPE payment_method AS ENUM ('stripe', 'direct');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('driver', 'workshop_owner', 'admin')),
  full_name TEXT NOT NULL,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  address_text TEXT NOT NULL,
  country_code CHAR(2) NOT NULL,
  phone_e164 TEXT NOT NULL,
  whatsapp_e164 TEXT,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  availability workshop_availability NOT NULL DEFAULT 'available_24_7',
  coverage_radius_km INTEGER NOT NULL DEFAULT 100 CHECK (coverage_radius_km BETWEEN 10 AND 500),
  vehicles vehicle_kind[] NOT NULL,
  faults fault_kind[] NOT NULL,
  callout_fee_usd NUMERIC(10, 2) NOT NULL,
  hourly_rate_usd NUMERIC(10, 2) NOT NULL,
  tow_per_km_usd NUMERIC(10, 2) NOT NULL DEFAULT 3.50,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
  review_count INTEGER NOT NULL DEFAULT 0,
  mobile_units INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workshops_location_gist ON workshops USING GIST (location);
CREATE INDEX idx_workshops_availability ON workshops (availability);

CREATE TABLE service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workshop_id UUID NOT NULL REFERENCES workshops(id),
  driver_name TEXT NOT NULL,
  driver_phone TEXT NOT NULL,
  vehicle_type vehicle_kind NOT NULL,
  vehicle_model TEXT NOT NULL,
  fault_type fault_kind NOT NULL,
  description TEXT NOT NULL,
  highway_note TEXT,
  driver_location GEOGRAPHY(POINT, 4326) NOT NULL,
  payment_method payment_method NOT NULL DEFAULT 'stripe',
  stripe_payment_intent_id TEXT,
  estimated_total_usd NUMERIC(10, 2) NOT NULL,
  status request_status NOT NULL DEFAULT 'received',
  media_urls TEXT[] DEFAULT '{}',
  is_sos BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_requests_driver_location ON service_requests USING GIST (driver_location);
CREATE INDEX idx_requests_workshop_status ON service_requests (workshop_id, status);

CREATE TABLE workshop_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID UNIQUE REFERENCES service_requests(id) ON DELETE CASCADE,
  workshop_id UUID NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
  driver_name TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fast Global Spatial Query Function (returns nearest workshops within radius)
CREATE OR REPLACE FUNCTION find_nearby_workshops(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_radius_km DOUBLE PRECISION DEFAULT 150,
  p_vehicle vehicle_kind DEFAULT NULL,
  p_fault fault_kind DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  name_ar TEXT,
  name_en TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  distance_km DOUBLE PRECISION,
  verified BOOLEAN,
  availability workshop_availability,
  rating NUMERIC,
  callout_fee_usd NUMERIC,
  hourly_rate_usd NUMERIC
)
LANGUAGE SQL STABLE AS $$
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography AS pt
  )
  SELECT
    w.id,
    w.name_ar,
    w.name_en,
    ST_Y(w.location::geometry) AS lat,
    ST_X(w.location::geometry) AS lng,
    ROUND((ST_Distance(w.location, o.pt) / 1000.0)::numeric, 2)::double precision AS distance_km,
    w.verified,
    w.availability,
    w.rating,
    w.callout_fee_usd,
    w.hourly_rate_usd
  FROM workshops w, origin o
  WHERE ST_DWithin(w.location, o.pt, p_radius_km * 1000.0)
    AND (p_vehicle IS NULL OR p_vehicle = ANY(w.vehicles))
    AND (p_fault IS NULL OR p_fault = ANY(w.faults))
  ORDER BY
    CASE w.availability WHEN 'available_24_7' THEN 0 WHEN 'busy' THEN 1 ELSE 2 END,
    ST_Distance(w.location, o.pt) ASC
  LIMIT 30;
$$;
`,
  },
  {
    path: 'src/lib/security.ts',
    language: 'ts',
    descriptionAr: 'طبقة حماية API: تحديد معدل الطلبات (Rate Limiting) والتحقق من المدخلات وتأمين الرؤوس.',
    descriptionEn: 'API security helpers: sliding-window rate limiter and safe headers.',
    content: `const requestLog = new Map<string, number[]>();

export function checkRateLimit(key: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const hits = (requestLog.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (hits.length >= limit) return false;
  hits.push(now);
  requestLog.set(key, hits);
  return true;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  return forwarded ? forwarded.split(',')[0].trim() : 'local';
}

export function sanitizeText(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLen);
}
`,
  },
  {
    path: 'src/lib/auth.ts',
    language: 'ts',
    descriptionAr: 'مصادقة آمنة لأصحاب الورش باستخدام توقيع HMAC-SHA256 وكلمات مرور مشفرة (scrypt).',
    descriptionEn: 'Secure workshop owner auth using Node scrypt hashing and HMAC-signed session tokens.',
    content: `import crypto from 'node:crypto';

const SECRET = process.env.SESSION_SECRET ?? '';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return \`\${salt}:\${derived}\`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(key, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(payload: { userId: string; role: string }): string {
  if (!SECRET) throw new Error('SESSION_SECRET env var is required');
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return \`\${data}.\${sig}\`;
}
`,
  },
  {
    path: 'src/lib/db.ts',
    language: 'ts',
    descriptionAr: 'اتصال آمن بقاعدة بيانات PostgreSQL عبر pg Pool مع استعلامات parameterized.',
    descriptionEn: 'PostgreSQL connection pool configured for parameterized PostGIS queries.',
    content: `import { Pool } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __truckaidPgPool: Pool | undefined;
}

export const db =
  global.__truckaidPgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 12,
    idleTimeoutMillis: 30_000,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false,
  });

if (process.env.NODE_ENV !== 'production') {
  global.__truckaidPgPool = db;
}
`,
  },
  {
    path: 'src/app/api/workshops/nearby/route.ts',
    language: 'ts',
    descriptionAr: 'نقطة API لجلب أقرب الورش عالمياً عبر PostGIS مع التحقق من المعاملات وحماية Rate Limit.',
    descriptionEn: 'Next.js Route Handler executing geospatial PostGIS search with validation and rate limiting.',
    content: `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/security';

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(5).max(500).default(150),
  vehicle: z.enum(['truck', 'trailer', 'reefer']).optional(),
  fault: z.enum(['tires', 'mechanical', 'electrical', 'towing', 'cooling']).optional(),
});

export async function GET(req: Request) {
  if (!checkRateLimit(\`nearby:\${getClientIp(req)}\`, 60, 60_000)) {
