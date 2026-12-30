type ContentSecurityPolicyOptions = {
  nonce?: string;
  isDevelopment?: boolean;
};

export function createContentSecurityPolicy({
  nonce,
  isDevelopment = false,
}: ContentSecurityPolicyOptions = {}) {
  const scriptSources = [
    "'self'",
    nonce ? `'nonce-${nonce}'` : null,
    nonce ? "'strict-dynamic'" : null,
    "https://cdnjs.cloudflare.com",
    "https://pagead2.googlesyndication.com",
    isDevelopment ? "'unsafe-eval'" : null,
  ].filter(Boolean);

  const styleSources = [
    "'self'",
    nonce ? `'nonce-${nonce}'` : "'unsafe-inline'",
  ].join(' ');

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "script-src-attr 'none'",
    `style-src ${styleSources}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data: https://*.googlesyndication.com https://*.doubleclick.net",
    "font-src 'self' data:",
    "connect-src 'self' https://cdnjs.cloudflare.com https://formsubmit.co https://*.amazonaws.com https://*.windows.net https://pagead2.googlesyndication.com https://*.googlesyndication.com https://googleads.g.doubleclick.net",
    "worker-src 'self' blob: https://cdnjs.cloudflare.com",
    "media-src 'self' blob: data:",
    "object-src 'none'",
    "frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.safeframe.googlesyndication.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'",
    !isDevelopment ? 'upgrade-insecure-requests' : null,
  ]
    .filter(Boolean)
    .join('; ');
}
