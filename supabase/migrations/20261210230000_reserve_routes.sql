-- Reserve every name a short code could shadow: app routes (now and planned), Next.js
-- internals and metadata routes, and top-level public/ names. app/[code] is the catch-all
-- for one segment, so a link whose code equals a static segment would never resolve.
-- Mirror of RESERVED_CODES in lib/short-code.ts: keep both lists identical.
--
-- Entries with a dot (favicon.ico, robots.txt ...) are already blocked by links_code_format;
-- they are listed so this list is the single complete reference.

alter table public.links drop constraint links_code_not_reserved;

alter table public.links add constraint links_code_not_reserved check (lower(code) not in (
  -- App routes that exist today
  'dashboard', 'report',
  -- Planned routes
  'api', 'auth', 'login', 'logout', 'signin', 'signup', 'settings', 'admin',
  'developers', 'status', 'pricing', 'terms', 'privacy', 'about', 'help',
  -- Product words that look official
  'app', 'links', 'new', 'edit', 'stats', 'health',
  -- Next.js internals and metadata file routes
  '_next', '_not-found', 'favicon', 'favicon.ico', 'robots', 'robots.txt',
  'sitemap', 'sitemap.xml', 'manifest', 'manifest.json', 'manifest.webmanifest',
  'icon', 'apple-icon', 'opengraph-image', 'twitter-image',
  -- Static asset names (public/ top level)
  'static', 'public', 'assets', 'sky'
)) not valid;

alter table public.links validate constraint links_code_not_reserved;
