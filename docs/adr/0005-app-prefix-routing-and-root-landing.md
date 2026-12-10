# 0005. Root Landing Page (`/`) and `/app/*` Authenticated App Prefix

Status: accepted

## Context

Before public launch on `https://pickitwell.ro`, keeping the authenticated client application at `/` (behind `/_protected`) meant search crawlers and anonymous visitors hitting `/` received a redirect to `/login?redirect=%2F` instead of the public marketing page at `/landing`. That pattern hurts root-domain organic indexing, forces redirect hops for social/search traffic, and prevents clean `robots.txt` separation between public marketing pages and authenticated app screens.

## Decision

We split the public marketing surface from the authenticated client PWA:

1. **Serve the marketing landing page directly at `/`** (`src/routes/index.tsx`), returning HTTP `200` with full SSR HTML, metadata, and structured data for anonymous visitors and search crawlers.
2. **Move the authenticated client application under `/app/*`** (`src/routes/_protected/app/*`: `/app`, `/app/search`, `/app/favorites`, `/app/stores`, `/app/profile`, `/app/products/$productId`, `/app/products/$productId/add-store`) while keeping `/admin/*` unchanged.
3. **Permanently redirect `/landing` → `/`** (`301`) so any pre-launch links or bookmarks pass SEO equity cleanly.
4. **Update `public/manifest.json` `start_url` to `"/app"`** while keeping `"id": "/"` and `"scope": "/"`. Installed PWAs launch straight into `/app`, and any standalone launch hitting `/` still redirects client-side to `/app`.

This supersedes the unified-`/` routing portion of [ADR 0002](0002-pwa-install-and-standalone-routing.md) while preserving its cookie-free client-side standalone detection and progressive install flow.

## Consequences

- `https://pickitwell.ro/` is directly indexable (`200 OK`, zero redirect hop) alongside `/metodologie`, `/disclaimer`, `/confidentialitate`, `/termeni`, and `/cookies`.
- `robots.txt` can cleanly disallow `/app`, `/admin`, and `/api` while keeping public and auth routes crawlable for `noindex` directives.
- All internal app links, auth default redirects (`sanitizeRedirectPath`), admin non-admin fallback redirects, and PWA `start_url` target `/app/*`.
