/**
 * Trusted client IP header(s) for Better Auth rate limiting.
 *
 * Railway sets `x-real-ip` from the TCP peer, and `pickitwell.ro` is DNS-only
 * in Cloudflare (ADR 0009), so `cf-connecting-ip` and `x-forwarded-for` are
 * client-spoofable and must not be trusted. If the domain is ever proxied
 * through Cloudflare, this list must be updated to trust Cloudflare's header.
 */
export const CLIENT_IP_HEADERS: string[] = ["x-real-ip"];
