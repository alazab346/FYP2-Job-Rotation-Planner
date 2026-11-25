// Response security headers for the JSON API (Phase 4A). The API never serves HTML, scripts or frames, so its Content
// Security Policy allows nothing. The web app's own CSP is set by its static host (apps/web build: dist/_headers).
// HSTS is sent only in production, where the API must be served over HTTPS.
import type { NextFunction, Request, Response } from "express";

export function securityHeaders({ production }: { production: boolean }) {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    // Every API response may contain personal or workforce data: never cache it in browsers or shared proxies.
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    if (production) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  };
}
