/** Tables on Cloudflare. No personal data: names are in the files, views are time and device type only. */
export const PREVIEW_TABLES = [
  "CREATE TABLE IF NOT EXISTS sites (name TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, version TEXT NOT NULL, expires_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS views (slug TEXT NOT NULL, at TEXT NOT NULL, device TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS views_slug ON views (slug)",
];
