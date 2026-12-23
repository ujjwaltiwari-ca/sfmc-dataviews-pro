/**
 * Under construction: holds the production site until the next version launches.
 * To reopen the site, delete this file and deploy.
 *
 * It answers 503 with Retry-After so search engines treat the closure as temporary.
 * robots.txt and the sitemap stay available for the same reason.
 * Preview deployments stay open.
 */
export const config = { matcher: '/((?!robots\\.txt$|sitemap\\.xml$|favicon\\.svg$|fonts/).*)' };

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DataViews.pro | Under construction</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/fonts/plus-jakarta-sans.css">
<style>
:root{color-scheme:light dark;--bg:#f8fafc;--text:#0f172a;--soft:#475569;--line:#cbd5e1}
@media (prefers-color-scheme:dark){:root{--bg:#0b1120;--text:#f1f5f9;--soft:#a3b1c6;--line:#334155}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:32px 20px;background:var(--bg);color:var(--text);font:17px/1.6 "Plus Jakarta Sans",system-ui,sans-serif}
main{max-width:560px}
.brand{display:flex;align-items:center;gap:12px;font-weight:700;margin-bottom:40px}
h1{font-size:clamp(30px,6vw,42px);line-height:1.15;letter-spacing:-.02em;margin:0 0 20px;text-wrap:balance}
p{margin:0 0 16px;color:var(--soft)}
</style>
</head>
<body>
<main>
<div class="brand"><img src="/favicon.svg" width="40" height="40" alt="">DataViews.pro</div>
<h1>Something exciting is on the way</h1>
<p>I’m building the next version of DataViews.pro, for people who work with Salesforce Marketing Cloud and Data 360 every day.</p>
<p>I want to test it properly before I launch it, so the site is under construction for now. Please check back soon.</p>
</main>
</body>
</html>`;

export default function middleware() {
  if (process.env.VERCEL_ENV !== 'production') return undefined;
  return new Response(PAGE, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '86400',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}
