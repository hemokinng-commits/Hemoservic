-- ============================================================================
-- hemoservice — Supabase PostgreSQL + PostGIS Schema
-- Run this complete script inside Supabase Dashboard -> SQL Editor -> New Query
-- Creates: profiles, workshops, requests + PostGIS RPC + RLS + Realtime
-- ============================================================================

-- 1) Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2) Updated-at helper trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3) TABLE: profiles (linked to Supabase Auth users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'driver' CHECK (role IN ('driver', 'workshop', 'dispatch')),
  full_name TEXT NOT NULL,
  identifier TEXT NOT NULL DEFAULT '',
  vehicle_plate TEXT,
  workshop_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper function to read current user's role safely without RLS recursion
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- Auto-create profile row when a new Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'driver');
  IF v_role NOT IN ('driver', 'workshop', 'dispatch') THEN
    v_role := 'driver';
  END IF;

  INSERT INTO public.profiles (id, role, full_name, identifier, vehicle_plate, workshop_id)
  VALUES (
    NEW.id,
    v_role,
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), SPLIT_PART(COALESCE(NEW.email, 'Driver'), '@', 1)),
    COALESCE(NEW.email, NEW.phone, ''),
    NULLIF(NEW.raw_user_meta_data ->> 'vehicle_plate', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'workshop_id', '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 4) TABLE: workshops (global mobile repair units & service centers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.workshops (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  city_id TEXT NOT NULL DEFAULT 'global',
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  location GEOGRAPHY(POINT, 4326),
  address_ar TEXT NOT NULL DEFAULT '',
  address_en TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  availability TEXT NOT NULL DEFAULT 'available_24_7'
    CHECK (availability IN ('available_24_7', 'busy', 'offline')),
  coverage_radius_km INTEGER NOT NULL DEFAULT 80 CHECK (coverage_radius_km > 0),
  vehicles TEXT[] NOT NULL DEFAULT ARRAY['truck']::TEXT[],
  faults TEXT[] NOT NULL DEFAULT ARRAY['tires', 'mechanical']::TEXT[],
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.80 CHECK (rating BETWEEN 0 AND 5),
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  callout_fee_usd NUMERIC(10, 2) NOT NULL DEFAULT 50,
  hourly_rate_usd NUMERIC(10, 2) NOT NULL DEFAULT 75,
  tow_per_km_usd NUMERIC(10, 2) NOT NULL DEFAULT 4,
  avg_response_min INTEGER NOT NULL DEFAULT 25,
  mobile_units INTEGER NOT NULL DEFAULT 1,
  reviews JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safely add any missing columns if public.workshops already existed beforehand
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS city_id TEXT NOT NULL DEFAULT 'global';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS name_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS name_en TEXT NOT NULL DEFAULT '';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS location GEOGRAPHY(POINT, 4326);
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS address_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS address_en TEXT NOT NULL DEFAULT '';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS whatsapp TEXT NOT NULL DEFAULT '';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS availability TEXT NOT NULL DEFAULT 'available_24_7';
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS coverage_radius_km INTEGER NOT NULL DEFAULT 80;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS vehicles TEXT[] NOT NULL DEFAULT ARRAY['truck']::TEXT[];
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS faults TEXT[] NOT NULL DEFAULT ARRAY['tires', 'mechanical']::TEXT[];
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS rating NUMERIC(3, 2) NOT NULL DEFAULT 4.80;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS review_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS callout_fee_usd NUMERIC(10, 2) NOT NULL DEFAULT 50;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS hourly_rate_usd NUMERIC(10, 2) NOT NULL DEFAULT 75;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS tow_per_km_usd NUMERIC(10, 2) NOT NULL DEFAULT 4;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS avg_response_min INTEGER NOT NULL DEFAULT 25;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS mobile_units INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS reviews JSONB NOT NULL DEFAULT '[]'::JSONB;
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.workshops ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE OR REPLACE FUNCTION public.sync_workshop_geography()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.location = ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::GEOGRAPHY;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workshops_geo ON public.workshops;
CREATE TRIGGER trg_workshops_geo
  BEFORE INSERT OR UPDATE OF lat, lng ON public.workshops
  FOR EACH ROW EXECUTE FUNCTION public.sync_workshop_geography();

DROP TRIGGER IF EXISTS trg_workshops_updated_at ON public.workshops;
CREATE TRIGGER trg_workshops_updated_at
  BEFORE UPDATE ON public.workshops
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_workshops_location_gist
  ON public.workshops USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_workshops_availability
  ON public.workshops (availability);

-- ============================================================================
-- 5) TABLE: requests (SOS & scheduled roadside assistance dispatches)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.requests (
  id TEXT PRIMARY KEY,
  driver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  workshop_id TEXT REFERENCES public.workshops(id) ON DELETE SET NULL,
  workshop_name_ar TEXT NOT NULL,
  workshop_name_en TEXT NOT NULL,
  city_id TEXT NOT NULL DEFAULT 'global',
  driver_name TEXT NOT NULL,
  driver_phone TEXT NOT NULL,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('truck', 'trailer', 'reefer')),
  vehicle_model TEXT NOT NULL,
  fault_type TEXT NOT NULL CHECK (fault_type IN ('tires', 'mechanical', 'electrical', 'towing', 'cooling')),
  description TEXT NOT NULL DEFAULT '',
  highway_note TEXT NOT NULL DEFAULT '',
  driver_lat DOUBLE PRECISION NOT NULL CHECK (driver_lat BETWEEN -90 AND 90),
  driver_lng DOUBLE PRECISION NOT NULL CHECK (driver_lng BETWEEN -180 AND 180),
  driver_location GEOGRAPHY(POINT, 4326),
  workshop_start_lat DOUBLE PRECISION NOT NULL CHECK (workshop_start_lat BETWEEN -90 AND 90),
  workshop_start_lng DOUBLE PRECISION NOT NULL CHECK (workshop_start_lng BETWEEN -180 AND 180),
  distance_km DOUBLE PRECISION NOT NULL DEFAULT 0,
  eta_minutes INTEGER NOT NULL DEFAULT 15,
  estimated_total_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  callout_fee_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'direct' CHECK (payment_method IN ('stripe', 'direct')),
  payment_status TEXT NOT NULL DEFAULT 'pay_on_site' CHECK (payment_status IN ('paid_stripe', 'pay_on_site')),
  status TEXT NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'en_route', 'on_site', 'completed', 'declined')),
  media_preview TEXT,
  media_name TEXT,
  progress DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 1),
  rated BOOLEAN NOT NULL DEFAULT FALSE,
  is_sos BOOLEAN NOT NULL DEFAULT FALSE,
  messages JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.sync_request_geography()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.driver_location = ST_SetSRID(ST_MakePoint(NEW.driver_lng, NEW.driver_lat), 4326)::GEOGRAPHY;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_requests_geo ON public.requests;
CREATE TRIGGER trg_requests_geo
  BEFORE INSERT OR UPDATE OF driver_lat, driver_lng ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.sync_request_geography();

DROP TRIGGER IF EXISTS trg_requests_updated_at ON public.requests;
CREATE TRIGGER trg_requests_updated_at
  BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_requests_driver_location_gist
  ON public.requests USING GIST (driver_location);
CREATE INDEX IF NOT EXISTS idx_requests_status
  ON public.requests (status);
CREATE INDEX IF NOT EXISTS idx_requests_created_at
  ON public.requests (created_at DESC);

-- ============================================================================
-- 6) PostGIS Nearest-Workshop RPC (global query anywhere on Earth)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.find_nearby_workshops(
  driver_lat DOUBLE PRECISION,
  driver_lng DOUBLE PRECISION,
  radius_km DOUBLE PRECISION DEFAULT 250,
  vehicle_filter TEXT DEFAULT NULL,
  fault_filter TEXT DEFAULT NULL,
  available_only BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
  id TEXT,
  name_ar TEXT,
  name_en TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  availability TEXT,
  verified BOOLEAN,
  rating NUMERIC,
  distance_km DOUBLE PRECISION
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    w.id,
    w.name_ar,
    w.name_en,
    w.lat,
    w.lng,
    w.availability,
    w.verified,
    w.rating,
    ST_Distance(
      w.location,
      ST_SetSRID(ST_MakePoint(driver_lng, driver_lat), 4326)::GEOGRAPHY
    ) / 1000.0 AS distance_km
  FROM public.workshops w
  WHERE ST_DWithin(
    w.location,
    ST_SetSRID(ST_MakePoint(driver_lng, driver_lat), 4326)::GEOGRAPHY,
    radius_km * 1000.0
  )
    AND (NOT available_only OR w.availability = 'available_24_7')
    AND (vehicle_filter IS NULL OR vehicle_filter = 'all' OR vehicle_filter = ANY(w.vehicles))
    AND (fault_filter IS NULL OR fault_filter = 'all' OR fault_filter = ANY(w.faults))
  ORDER BY distance_km ASC
  LIMIT 40;
$$;

-- ============================================================================
-- 7) Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;

-- profiles policies
DROP POLICY IF EXISTS "profiles_select_self_or_dispatch" ON public.profiles;
CREATE POLICY "profiles_select_self_or_dispatch"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.current_user_role() = 'dispatch');

DROP POLICY IF EXISTS "profiles_insert_self" ON public.profiles;
CREATE POLICY "profiles_insert_self"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- workshops policies (public read for roadside discovery; authenticated writes)
DROP POLICY IF EXISTS "workshops_public_read" ON public.workshops;
CREATE POLICY "workshops_public_read"
  ON public.workshops FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "workshops_auth_insert" ON public.workshops;
CREATE POLICY "workshops_auth_insert"
  ON public.workshops FOR INSERT
  TO authenticated
  WITH CHECK (
    public.current_user_role() IN ('workshop', 'dispatch')
    AND (owner_id = auth.uid() OR owner_id IS NULL)
  );

DROP POLICY IF EXISTS "workshops_owner_or_dispatch_update" ON public.workshops;
CREATE POLICY "workshops_owner_or_dispatch_update"
  ON public.workshops FOR UPDATE
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.current_user_role() = 'dispatch'
    OR (
      public.current_user_role() = 'workshop'
      AND id = (SELECT workshop_id FROM public.profiles WHERE id = auth.uid())
    )
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR public.current_user_role() = 'dispatch'
    OR (
      public.current_user_role() = 'workshop'
      AND id = (SELECT workshop_id FROM public.profiles WHERE id = auth.uid())
    )
  );

-- requests policies (authenticated owners, assigned workshops, and dispatch)
DROP POLICY IF EXISTS "requests_select_authorized" ON public.requests;
CREATE POLICY "requests_select_authorized"
  ON public.requests FOR SELECT
  TO authenticated
  USING (
    driver_id = auth.uid()
    OR public.current_user_role() = 'dispatch'
    OR (
      public.current_user_role() = 'workshop'
      AND workshop_id = (SELECT workshop_id FROM public.profiles WHERE id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "requests_insert_authenticated" ON public.requests;
CREATE POLICY "requests_insert_authenticated"
  ON public.requests FOR INSERT
  TO authenticated
  WITH CHECK (driver_id = auth.uid() OR public.current_user_role() = 'dispatch');

DROP POLICY IF EXISTS "requests_update_authorized" ON public.requests;
CREATE POLICY "requests_update_authorized"
  ON public.requests FOR UPDATE
  TO authenticated
  USING (
    driver_id = auth.uid()
    OR public.current_user_role() = 'dispatch'
    OR (
      public.current_user_role() = 'workshop'
      AND workshop_id = (SELECT workshop_id FROM public.profiles WHERE id = auth.uid())
    )
  )
  WITH CHECK (
    driver_id = auth.uid()
    OR public.current_user_role() = 'dispatch'
    OR (
      public.current_user_role() = 'workshop'
      AND workshop_id = (SELECT workshop_id FROM public.profiles WHERE id = auth.uid())
    )
  );

-- ============================================================================
-- 8) Enable Realtime Broadcasts on workshops & requests
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'workshops'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workshops;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.requests;
  END IF;
END $$;

-- ============================================================================
-- 9) Optional starter workshop rows (safe to re-run)
-- ============================================================================
INSERT INTO public.workshops (
  id, city_id, name_ar, name_en, lat, lng, address_ar, address_en,
  phone, whatsapp, verified, availability, coverage_radius_km,
  vehicles, faults, rating, review_count, callout_fee_usd, hourly_rate_usd,
  tow_per_km_usd, avg_response_min, mobile_units
) VALUES
  ('ws-ruh-1', 'riyadh', 'الدرع الثقيل لصيانة الشاحنات المتنقلة', 'HeavyShield Mobile Truck Recovery',
   24.7485, 46.7124, 'طريق الدمام السريع، مخرج 10، الرياض', 'Dammam Highway, Exit 10, Riyadh',
   '+966501122334', '966501122334', TRUE, 'available_24_7', 120,
   ARRAY['truck', 'trailer', 'reefer'], ARRAY['tires', 'mechanical', 'electrical', 'towing'],
   4.9, 184, 55, 80, 4.2, 18, 5),
  ('ws-dxb-1', 'dubai', 'إمارات فليت للصيانة السريعة 24/7', 'Emirates Fleet Rapid Rescue 24/7',
   25.0480, 55.1200, 'المنطقة الحرة بجبل علي، البوابة 4', 'Jebel Ali Free Zone, Gate 4, Dubai',
   '+971502233445', '971502233445', TRUE, 'available_24_7', 140,
   ARRAY['truck', 'trailer', 'reefer'], ARRAY['tires', 'mechanical', 'electrical', 'towing', 'cooling'],
   4.9, 246, 65, 95, 4.5, 16, 7),
  ('ws-lon-1', 'london', 'M25 إكسبريس لإنقاذ الشاحنات', 'M25 Express HGV Recovery',
   51.4826, 0.2891, 'مخرج Thurrock التجاري، طريق M25', 'Thurrock Commercial Corridor, M25',
   '+447700900123', '447700900123', TRUE, 'available_24_7', 110,
   ARRAY['truck', 'trailer'], ARRAY['tires', 'mechanical', 'towing'],
   4.8, 132, 75, 110, 5.0, 22, 4)
ON CONFLICT (id) DO NOTHING;
