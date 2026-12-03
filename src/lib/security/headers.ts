/**
 * HTTP response headers sent with every page and API answer.
 *
 * The policy allows only this app's own files, plus Google Fonts (the template's stylesheet imports it).
 * Inline scripts and styles are still allowed because Next.js and the template need them; a nonce-based
 * policy that removes 'unsafe-inline' for scripts is a planned next step.
 */
export type Header = { key: string; value: string };

export function contentSecurityPolicy(production: boolean): string {
  const scripts = ["'self'", "'unsafe-inline'", ...(production ? [] : ["'unsafe-eval'"])]; // development hot reload needs eval
  return [
    "default-src 'self'",
    `script-src ${scripts.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self'",
    `connect-src 'self'${production ? "" : " ws: wss:"}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(production ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function securityHeaders(production: boolean): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(production) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
  ];
}
