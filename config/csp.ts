export function buildCsp(apiRoot: string): string {
  const api = /^https?:\/\//i.test(apiRoot) ? ` ${new URL(apiRoot).origin}` : "";
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data:",
    "font-src 'self'",
    `connect-src 'self'${api}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ") + ";";
}
