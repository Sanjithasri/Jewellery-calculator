-- Aurum Atelier Multi-Category Jewellery Inventory & Pricing Management System
-- Supabase PostgreSQL Schema, Constraints, Row Level Security (RLS) & Storage Policies

-- 1. JEWELLERY CATEGORIES
CREATE TABLE IF NOT EXISTS public.jewellery_categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  id_prefix TEXT NOT NULL UNIQUE CHECK (char_length(id_prefix) BETWEEN 2 AND 6),
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. JEWELLERY PRODUCTS (Individual Designs)
CREATE TABLE IF NOT EXISTS public.jewellery_products (
  id BIGSERIAL PRIMARY KEY,
  jewellery_code TEXT NOT NULL UNIQUE,
  category_id BIGINT NOT NULL REFERENCES public.jewellery_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  jewellery_name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  image_source TEXT NOT NULL DEFAULT 'illustrative' CHECK (image_source IN ('illustrative', 'uploaded')),
  image_status TEXT NOT NULL DEFAULT 'missing' CHECK (image_status IN ('available', 'missing', 'failed')),
  image_search_query TEXT NOT NULL DEFAULT '',
  image_provider TEXT NOT NULL DEFAULT '',
  image_license TEXT NOT NULL DEFAULT '',
  image_attribution TEXT NOT NULL DEFAULT '',
  source_image_url TEXT NOT NULL DEFAULT '',
  image_fetch_error TEXT NOT NULL DEFAULT '',
  purity TEXT NOT NULL CHECK (purity IN ('18K', '21K', '22K', '24K')),
  making_charge NUMERIC(12, 2) NOT NULL CHECK (making_charge >= 0),
  making_charge_type TEXT NOT NULL CHECK (making_charge_type IN ('per_gram', 'fixed')),
  wastage_percentage NUMERIC(5, 2) NOT NULL CHECK (wastage_percentage >= 0 AND wastage_percentage <= 100),
  tax_percentage NUMERIC(5, 2) NOT NULL DEFAULT 3.00 CHECK (tax_percentage >= 0 AND tax_percentage <= 100),
  stone_charge NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (stone_charge >= 0),
  additional_charge NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (additional_charge >= 0),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_code ON public.jewellery_products (upper(jewellery_code));
CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.jewellery_products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_active ON public.jewellery_products (is_active);
CREATE INDEX IF NOT EXISTS idx_products_purity ON public.jewellery_products (purity);

-- 3. ADMIN USERS
CREATE TABLE IF NOT EXISTS public.admin_users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. BILLING RECORDS
CREATE TABLE IF NOT EXISTS public.billing_records (
  id BIGSERIAL PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  product_id BIGINT REFERENCES public.jewellery_products(id) ON DELETE SET NULL,
  jewellery_code TEXT NOT NULL,
  jewellery_name TEXT NOT NULL,
  category TEXT NOT NULL,
  purity TEXT NOT NULL CHECK (purity IN ('18K', '21K', '22K', '24K')),
  weight_grams NUMERIC(10, 3) NOT NULL CHECK (weight_grams > 0),
  gold_rate NUMERIC(12, 2) NOT NULL CHECK (gold_rate >= 0),
  gold_amount NUMERIC(14, 2) NOT NULL CHECK (gold_amount >= 0),
  making_charge NUMERIC(12, 2) NOT NULL CHECK (making_charge >= 0),
  making_charge_type TEXT NOT NULL CHECK (making_charge_type IN ('per_gram', 'fixed')),
  making_charge_amount NUMERIC(14, 2) NOT NULL CHECK (making_charge_amount >= 0),
  wastage_percentage NUMERIC(5, 2) NOT NULL CHECK (wastage_percentage >= 0 AND wastage_percentage <= 100),
  wastage_amount NUMERIC(14, 2) NOT NULL CHECK (wastage_amount >= 0),
  stone_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  additional_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(14, 2) NOT NULL CHECK (subtotal >= 0),
  tax_percentage NUMERIC(5, 2) NOT NULL CHECK (tax_percentage >= 0 AND tax_percentage <= 100),
  tax_amount NUMERIC(14, 2) NOT NULL CHECK (tax_amount >= 0),
  final_cost NUMERIC(14, 2) NOT NULL CHECK (final_cost >= 0),
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone TEXT NOT NULL DEFAULT '',
  rate_source TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_created_at ON public.billing_records (created_at DESC);

-- ENABLE ROW LEVEL SECURITY
ALTER TABLE public.jewellery_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jewellery_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_records ENABLE ROW LEVEL SECURITY;

-- PUBLIC READ-ONLY POLICIES FOR ACTIVE CATALOGUE ITEMS
DROP POLICY IF EXISTS "Public read active categories" ON public.jewellery_categories;
CREATE POLICY "Public read active categories"
  ON public.jewellery_categories
  FOR SELECT
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read active products" ON public.jewellery_products;
CREATE POLICY "Public read active products"
  ON public.jewellery_products
  FOR SELECT
  USING (is_active = TRUE);

-- AUTHENTICATED ADMIN WRITE POLICIES (when using Supabase Auth JWT role = 'authenticated' or service_role)
DROP POLICY IF EXISTS "Authenticated manage categories" ON public.jewellery_categories;
CREATE POLICY "Authenticated manage categories"
  ON public.jewellery_categories
  FOR ALL
  TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Authenticated manage products" ON public.jewellery_products;
CREATE POLICY "Authenticated manage products"
  ON public.jewellery_products
  FOR ALL
  TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Public create billing estimate" ON public.billing_records;
CREATE POLICY "Public create billing estimate"
  ON public.billing_records
  FOR INSERT
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Authenticated read billing records" ON public.billing_records;
CREATE POLICY "Authenticated read billing records"
  ON public.billing_records
  FOR SELECT
  TO authenticated
  USING (TRUE);

-- SUPABASE STORAGE BUCKET FOR PRODUCT PHOTOGRAPHS
INSERT INTO storage.buckets (id, name, public)
VALUES ('jewellery-images', 'jewellery-images', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read jewellery images" ON storage.objects;
CREATE POLICY "Public read jewellery images"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'jewellery-images');

DROP POLICY IF EXISTS "Authenticated upload jewellery images" ON storage.objects;
CREATE POLICY "Authenticated upload jewellery images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'jewellery-images');

DROP POLICY IF EXISTS "Authenticated update jewellery images" ON storage.objects;
CREATE POLICY "Authenticated update jewellery images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'jewellery-images');

DROP POLICY IF EXISTS "Authenticated delete jewellery images" ON storage.objects;
CREATE POLICY "Authenticated delete jewellery images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'jewellery-images');
