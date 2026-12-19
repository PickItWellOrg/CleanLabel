# 0009. Product Image Variants, ThumbHash Placeholders & R2 CDN Delivery

Status: accepted

## Context

PickItWell's consumer product browsing surfaces (Home, Search, Favorites, Landing, and Product Details) previously served a single ~2048px JPEG (~300–800 KB) per product image directly from an uncached `pub-*.r2.dev` origin without `Cache-Control` headers or placeholders. Inside grocery stores on weak mobile data connections, product cards suffered blank placeholder flashes and slow image loads, while still needing high-resolution photos on the product detail 5× zoom lightbox so shoppers can read tiny ingredient labels.

PickItWell is hosted on a Railway Hobby Node.js service with the root domain `pickitwell.ro` kept DNS-only for Railway, and operates under a zero-cost image transformation budget.

## Decision

1. **Proxied R2 Custom Domain & Immutable Caching**:
   - Serve product media through a proxied Cloudflare R2 Custom Domain (`media.pickitwell.ro`, configured in Cloudflare R2 settings while keeping `pickitwell.ro` DNS-only).
   - Emit `<link rel="preconnect">` and `<link rel="dns-prefetch">` hints in the root document `<head>` from `R2_PUBLIC_DOMAIN`.
   - Upload R2 objects with `Cache-Control: public, max-age=31536000, immutable`.

2. **Server-Side Static 3-Variant WebP Pipeline (`sharp`)**:
   - Process admin product uploads on the server via `POST /api/uploads/product-image` using `sharp` (auto-applying EXIF orientation, stripping EXIF/GPS metadata, and encoding `libwebp` buffers in parallel):
     - `thumb`: max edge `480px` (quality 80) for catalog cards and admin thumbnails.
     - `display`: max edge `960px` (quality 82) for product detail preview tiles and admin reference panes.
     - `full`: max edge `2048px` (quality 85) for the product detail 5× zoom lightbox.
   - Store objects under a deterministic key convention (`products/<uuid>/<side>-<variant>.webp`), persist only the canonical `full` URL in Postgres (`image_front_url`, `image_back_url`), and derive `thumb`/`display` URLs and `srcSet` strings purely on the client/SSR without extra DB columns.
   - Clean up all 3 variant objects best-effort when an admin replaces/clears a product photo or deletes a product.

3. **SSR-Safe ThumbHash Placeholders & `<ProductImage>` (Amended)**:
   - Compute a base64 ThumbHash (~35 bytes) during server processing and persist it in nullable `image_front_thumbhash` and `image_back_thumbhash` columns on `products`.
   - Decode ThumbHashes synchronously via pure-JS `thumbHashToDataURL()` (with an in-memory bounded cache) during SSR and initial hydration **only for above-the-fold images** (`priority="high"` or `loading="eager"`, such as the first 4 catalog cards and Product Detail hero photos), so LCP and initial viewport cards have frame-0 blurred previews matching `object-cover` / `object-contain` and fade smoothly into the loaded WebP while skipping transitions for already-cached images and `prefers-reduced-motion: reduce`.
   - For below-the-fold `loading="lazy"` images, render `null` during SSR and initial hydration (avoiding ~387 KB of inline PNG data-URI bloat in SSR HTML and ~95 ms of synchronous hydration CPU across ~72 catalog cards on `/app/search`), and decode lazily on the client via a single shared `IntersectionObserver` (`rootMargin: "300px 0px"`), skipping decoding entirely if the image is already cached or loaded.
   - Load `full` WebP in the product detail lightbox only on demand (prefetched on tile hover/focus) with the already-cached `display` variant acting as an immediate backdrop, and decode `activeThumbhash` in the lightbox only when the dialog is open and no distinct `display` variant is available.

4. **Idempotent Backfill CLI (`scripts/backfill-product-images.ts`)**:
   - Migrate existing R2 product images to the 3-variant WebP + ThumbHash format while skipping already-migrated canonical URLs and external non-R2 URLs, keeping legacy `.jpg` files untouched unless `--delete-old` is explicitly passed.

## Considered Options

- **Cloudflare Image Transformations (`/cdn-cgi/image`)**: Rejected to avoid usage-based transformation fees and per-zone billing dependencies when static pre-generated variants cost \$0 on R2.
- **Cloudflare Worker image resizing**: Rejected to avoid duplicating sharp/WebP encoding pipelines in Worker isolates or hitting Worker CPU limits on large phone photos.
- **Browser-side multi-variant encoding**: Rejected because encoding 3 WebP variants + ThumbHash in-browser slows mobile admin uploads, varies across browser WebP encoders, and risks inconsistent dimensions/metadata stripping.
- **Inline WebP LQIP / JSONB URL maps**: Rejected because ThumbHash is ~3× smaller (~35 chars), preserves aspect ratio natively in pure JS, and deterministic `-thumb`/`-display`/`-full` suffixes keep existing URL columns simple and backward-compatible with legacy `.jpg` URLs.

## Consequences

- Changing variant widths or formats in the future requires updating `PRODUCT_IMAGE_VARIANTS` and re-running the backfill script.
- Store Submission proof photos are also processed server-side via `POST /api/uploads/store-proof` (`useStoreProofUploadMutation`), which validates file size and magic bytes, enforces per-user upload rate limits and single-use ownership via `store_proof_uploads`, re-encodes to WebP with EXIF metadata stripped, and writes objects with `Cache-Control: private, max-age=3600` instead of direct browser-to-R2 presigned uploads—preventing unvalidated or abusive uploads from reaching R2 and ensuring deleted proofs are not cached on Cloudflare for a year.
- Scoping synchronous SSR ThumbHash decoding to above-the-fold (`high`/`eager`) images trades off instant frame-0 blurred previews for deep offscreen cards (which now decode 300px before entering the viewport via a shared `IntersectionObserver`) in exchange for ~387 KB smaller SSR HTML payloads and substantially faster initial hydration on catalog routes; reverting to eager SSR decoding for specific surfaces only requires setting `loading="eager"`.
- Legacy `.jpg` and external URLs continue rendering transparently without `srcSet` via `getProductImageVariantUrl` fallback until migrated.
