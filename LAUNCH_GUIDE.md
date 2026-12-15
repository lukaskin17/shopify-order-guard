# OrderGuard: MOQ & Cart Rules — Launch & App Store Submission Guide

## 1. Local Live Test on `plata-apps.myshopify.com` (2 minutes)

Open PowerShell in `l:\Plata\shopify-order-guard` and run:

```powershell
npx.cmd shopify app dev --store plata-apps.myshopify.com
```

What Shopify CLI will do automatically:
1. Open your browser to log into your Shopify Partners account (`lucas.amadei@gmail.com`).
2. Ask **"Create this project as a new app on Shopify?"** → choose **Yes** → keep name `OrderGuard: MOQ & Cart Rules`.
3. Automatically fill `client_id` in `shopify.app.toml`, compile both Shopify Functions (`order-guard-validation` and `order-guard-delivery`) to WebAssembly, create a temporary Cloudflare tunnel, and give you a **Preview URL** to install on `plata-apps.myshopify.com`.
4. Press `p` in the terminal to open the app inside `plata-apps.myshopify.com`, configure a rule (e.g., Min Subtotal `$50` + Block P.O. Box), click **Save & Sync to Checkout**, and test it directly in your dev store checkout!

---

## 2. Production Hosting (Cost: $0/month to start)

Because Shopify Functions execute 100% on Shopify's servers (in WebAssembly), your app server only serves the Admin settings UI when merchants change rules.

Recommended $0/month stack:
- **Database:** [Neon.tech](https://neon.tech) Free Postgres (or Turso/SQLite volume) — update `prisma/schema.prisma` `provider = "postgresql"` if using Neon/Supabase.
- **Web Server:** [Render.com](https://render.com) Free Docker Web Service (already configured via `render.yaml` + `Dockerfile`), or Fly.io / Railway.
- After deploying your server URL (e.g. `https://orderguard-shopify-app.onrender.com`):
  1. Update `application_url` and `[auth] redirect_urls` in `shopify.app.toml`.
  2. Run `npx.cmd shopify app deploy` to publish your app version & both Wasm Functions to Shopify.

---

## 3. Shopify Managed Pricing Setup (Partner Dashboard → Apps → OrderGuard → Distribution → Manage Pricing)

Configure these 3 plans directly inside Shopify Partner Dashboard (**Managed Pricing**, 0% revenue share on your first $1,000,000 USD):

| Plan | Price | Trial | Highlights |
|---|---|---|---|
| **Free** | `$0 / month` | — | 1 active Cart/MOQ or Shipping rule · Unlimited checkouts · 100% native Shopify Functions |
| **Pro** | `$12.99 / month` | 7-day free trial | Unlimited MOQ & Case-Pack Multiples · P.O. Box & ZIP blocking · Unlimited Hide/Rename shipping rules · Custom error messages |
| **Plus** | `$29.99 / month` | 7-day free trial | Everything in Pro · Built for Shopify Plus & B2B high-volume stores · Priority email support |

---

## 4. Shopify App Store Listing Copy (Ready to Copy-Paste)

### App Name (28/30 chars)
`OrderGuard: MOQ & Cart Rules`

### Tagline (61/62 chars)
`Enforce MOQ, case packs, PO Box blocks & smart shipping rules`

### Category
- Primary: **Orders and shipping → Order limits** (or **Checkout → Checkout rules**)
- Secondary: **Orders and shipping → Shipping rates**

### Key Benefits (3 bullets)
1. **Enforce MOQ, Case Packs & Order Limits:** Set minimum/maximum order subtotals, total cart quantities, per-product MOQs, and case-pack multiples (e.g. buy in packs of 6 or 12) across variants.
2. **Block P.O. Boxes & Restricted ZIP Codes:** Prevent costly failed deliveries by blocking P.O. Boxes, APO/FPO/DPO addresses, and custom postal/ZIP prefixes before payment.
3. **Hide or Rename Shipping Methods Dynamically:** Automatically hide Express or Free Shipping for remote ZIPs, P.O. Boxes, or orders below a subtotal threshold — all powered by native Shopify Functions.

### Full Description
> **Stop losing margin to under-minimum orders, broken case packs, and undeliverable P.O. Box shipments — with zero theme code.**
>
> **OrderGuard: MOQ & Cart Rules** combines two native **Shopify Functions** (`Cart & Checkout Validation` + `Delivery Customization`) into one lightweight, sub-5ms app that works on **every Shopify plan (Basic, Grow, Advanced, and Plus)**.
>
> ### Cart, MOQ & Address Protection
> - **Minimum & Maximum Order Subtotal:** Enforce wholesale minimums or high-ticket fraud caps.
> - **Total Cart Quantity Limits:** Require a minimum item count or cap total units per order.
> - **Per-Product MOQ, Max Qty & Case-Pack Multiples:** Enforce multiples of 6, 12, or 24 summed automatically across all variants of a product.
> - **P.O. Box, APO/FPO & ZIP Prefix Blocker:** Stop unshippable addresses directly inside Shopify Checkout.
> - **Custom Localized Error Messages:** Personalize every message with dynamic placeholders (`{min}`, `{max}`, `{current}`, `{product}`, `{multiple}`, `{zip}`).
>
> ### Dynamic Shipping & Delivery Customization
> - **Hide Shipping Methods:** Automatically hide FedEx/UPS/Express when a buyer enters a P.O. Box, or hide Free Shipping below your target subtotal.
> - **Rename Delivery Options:** Add clear transit-time notices (e.g., *"Standard Shipping — 5-7 Business Days"*) for remote ZIP prefixes or international destinations.
> - **1-Click Presets:** Launch proven shipping rules in seconds.
>
> ### Built for Speed & Privacy
> - **100% Native Shopify Functions:** Runs directly on Shopify's servers in under 5ms — no Liquid edits, no storefront JavaScript, zero speed impact.
> - **Zero Customer PII Stored:** All rules live safely inside your store's Shopify metafields.
> - **Safe-Fail Checkout Protection:** Never accidentally locks out customers.

### App Icon
Upload `assets/app-icon-1200x1200.png` (1200×1200px PNG).

### 60-Second App Review Screencast Script (Loom / OBS)
1. **0:00–0:15:** Show OrderGuard Dashboard inside `plata-apps.myshopify.com`, showing both native Shopify Functions active.
2. **0:15–0:30:** Open **Cart & MOQ Rules**, set Min Subtotal `$100` + enable **Block P.O. Box**, click **Save & Sync to Checkout** (toast confirms).
3. **0:30–0:45:** Open storefront checkout with a `$40` item and address `"PO Box 123"` → show Shopify natively displaying both OrderGuard validation error messages and blocking checkout.
4. **0:45–1:00:** Open **Shipping Rules**, click **Preset: Hide Free Shipping < $75**, click **Save & Sync to Checkout**, refresh checkout shipping step to show Free Shipping dynamically hidden.

---

## 5. Verification Checklist (Already Automated & Passing)
- [x] `shopify.app.toml` validated by Shopify CLI 5.2.5
- [x] `extensions/order-guard-validation` compiled cleanly to `dist/function.wasm`
- [x] `extensions/order-guard-delivery` compiled cleanly to `dist/function.wasm`
- [x] All 3 mandatory GDPR compliance webhooks implemented (`customers/data_request`, `customers/redact`, `shop/redact`)
- [x] `npm run typecheck` passed with 0 errors
- [x] `npm test` (9/9 Vitest unit tests covering all Cart & Delivery rules) passed
- [x] `npm run build` production React Router bundle built cleanly
