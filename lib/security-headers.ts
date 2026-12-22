// No nonce-only script policy: Next static HTML currently uses inline hydration
// scripts. A strict script policy requires a dedicated migration to nonce-based rendering.
export const securityHeaders = [
  {key:"X-Content-Type-Options",value:"nosniff"},
  {key:"X-Frame-Options",value:"DENY"},
  {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
  {key:"Permissions-Policy",value:"camera=(), geolocation=(), microphone=(self), payment=(), usb=()"},
  {key:"Content-Security-Policy",value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"},
];
