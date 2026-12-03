# Aurum Atelier — Multi-Category Jewellery Inventory & Cost Calculator

A full-stack **Live Gold Rate & Multi-Category Jewellery Pricing Management System** supporting 60+ individual jewellery designs across 12 categories, distinct per-design images and pricing rules, automatic Jewellery ID lookup, live gold rate integration, GST invoice generation, CSV/Excel import & export, and dual-mode persistence (**Supabase PostgreSQL + Supabase Storage** or **local SQLite + file storage**).

## Quick Start (Local SQLite Mode)

Requires **Node.js >= 22** (zero external runtime npm dependencies needed).

```bash
npm start
```

Open [http://127.0.0.1:600](http://127.0.0.1:600) in your browser.

### Run Automated Tests

```bash
npm test
```

## Switching to Supabase PostgreSQL + Storage

1. Create a Supabase project and run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL Editor. This creates:
   - `jewellery_categories`
   - `jewellery_products`
   - `admin_users`
   - `billing_records`
   - Row Level Security (RLS) policies & the `jewellery-images` Storage bucket.
2. Copy `.env.example` to `.env` (or export environment variables):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET=jewellery-images`
3. Start the server (`node --env-file=.env src/server.js`). On first run, all 12 categories and 60 individual designs are automatically seeded into Supabase.

## Default Administrator Credentials

- **Username:** `admin`
- **Password:** `Aurum@2026`

Override via `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables.

## Dataset Distribution (60 Seeded Designs)

| Category | Prefix | Designs |
| --- | --- | --- |
| Necklaces | `NCK` | 40 (`NCK001`–`NCK040`) |
| Chains | `CHN` | 30 (`CHN001`–`CHN030`) |
| Bangles | `BNG` | 35 (`BNG001`–`BNG035`) |
| Bracelets | `BRC` | 20 (`BRC001`–`BRC020`) |
| Earrings | `ERG` | 40 (`ERG001`–`ERG040`) |
| Rings | `RNG` | 40 (`RNG001`–`RNG040`) |
| Pendants | `PND` | 25 (`PND001`–`PND025`) |
| Mangalsutra | `MGS` | 20 (`MGS001`–`MGS020`) |
| Anklets | `ANK` | 15 (`ANK001`–`ANK015`) |
| Waist Belts / Vaddanam | `WBL` | 10 (`WBL001`–`WBL010`) |
| Nose Jewellery | `NSJ` | 10 (`NSJ001`–`NSJ010`) |
| Jewellery Sets | `JWS` | 15 (`JWS001`–`JWS015`) |

> **Note on Product Images:** Each of the 60 seeded designs renders a distinct illustrative SVG design card labeled `Illustrative Design Render` (never represented as an actual shop photograph). Administrators can upload and replace real product photographs (`PNG`, `JPEG`, `WebP`) in the Admin Dashboard.


## Genuine catalogue photographs

The starter catalogue contains 60 designs (5 per category). It does not bundle fabricated jewellery pictures. Products without an approved photograph show a neutral “Photo not added yet” tile.

To retrieve genuine product-photo candidates, run the application on a machine with internet access. Wikimedia Commons search is available without an API key and filters for CC0, CC-BY, CC-BY-SA and public-domain licenses. Optional provider keys can be added to your local `.env` file using `.env.example` as a template:

- `PEXELS_API_KEY`
- `UNSPLASH_ACCESS_KEY`
- `PIXABAY_API_KEY`

Use the administrator image-search and bulk-fetch tools to review candidates and store approved images. A search result is not proof that the photograph visually matches the product; inspect each selected image in the admin interface. Do not commit `.env` or share API keys. The uploaded archive contained a Pixabay key in its environment files; that key has been removed from this corrected copy and should be rotated at Pixabay.
