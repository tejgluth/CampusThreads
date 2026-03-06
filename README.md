# CampusThreads Storefront (Offline Shopify Export)

Production-style, “Shopify-like” storefront built with **Next.js (App Router) + TypeScript + Tailwind** and deployed to **Cloudflare Workers** using the official **OpenNext Cloudflare adapter**.

Key constraints:

- **No runtime Shopify calls** (catalog/content is local JSON).
- **No hotlinked Shopify CDN images at runtime** (media is downloaded into `public/` during sync).
- **No payment provider** (Checkout is a placeholder).

## Prereqs

- Node.js 20+
- npm
- Cloudflare Wrangler (installed as a dev dependency)

Before deploying, verify Cloudflare auth (per `$cloudflare-deploy` skill guidance):

```bash
npx wrangler whoami
```

If you’re not authenticated:

```bash
npx wrangler login
```

## Environment Variables

Catalog export uses the Shopify Storefront API token locally (never used at runtime).

Create `.dev.vars` from the example and fill in your token:

```bash
cp .dev.vars.example .dev.vars
```

Required keys:

- `SHOPIFY_STORE_DOMAIN` (example: `https://campusthreads.us/`)
- `SHOPIFY_STOREFRONT_TOKEN`
- `SHOPIFY_API_VERSION` (defaults to `2026-01` if missing)

Optional (runtime) keys for inventory tracking via Supabase:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (or `SUPABASE_SERVICE_ROLE_KEY` on the server)

## Export / Sync Shopify Catalog + Media

This exports JSON into `reference/` and produces runtime static assets in `public/`.

```bash
npm run sync:shopify
```

Outputs:

- `reference/shopify-export/products.json`
- `reference/shopify-export/collections.json`
- `reference/shopify-export/collection-products.json`
- `reference/shopify-export/pages.json`
- `reference/shopify-export/policies.json`
- `reference/shopify-export/menus.json`
- `reference/shopify-export/media-map.json`
- `reference/shopify-export/export-report.md`
- Downloaded images: `public/shopify-media/<sha256>.<ext>`
- Runtime JSON mirror: `public/shopify-data/*.json`

## Local Development

Run Next.js dev server:

```bash
npm run dev
```

## Workers Preview (Workerd)

Build + run locally in a Workers-like runtime:

```bash
npm run preview
```

## Deploy (Cloudflare Workers)

Build + deploy to Cloudflare Workers:

```bash
npm run deploy
```

## Updating The Catalog

1. Re-run the export:
   ```bash
   npm run sync:shopify
   ```
2. Redeploy:
   ```bash
   npm run deploy
   ```

## Supabase Inventory (Setup Only)

This project includes an optional inventory API endpoint:

- `GET /api/inventory?variantId=<shopifyVariantGid>`

If Supabase isn’t configured, it returns `{ configured: false }` and the storefront continues to work normally.

Expected table (create in Supabase later):

```sql
create table if not exists inventory (
  variant_id text primary key,
  quantity integer not null default 0
);
```

Configure secrets for Workers later (recommended):

```bash
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
# Optional (server-only):
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

## PayPal TODO (No Code Yet)

High-level steps for later:

1. Add a server-side order creation flow (Shopify Admin API or a separate backend) and decide where order state lives.
2. Create a PayPal integration layer that:
   - creates an order
   - redirects/handles approvals
   - captures payment
   - writes back fulfillment + confirmation emails
3. Replace `/checkout` placeholder with the real flow and keep `/checkout/success` for the post-capture receipt.
