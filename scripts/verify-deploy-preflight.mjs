import { loadEnvLocal } from './loadEnvLocal.mjs';

loadEnvLocal();

const stagingVars = ['STAGING_PASSWORD', 'STAGING_COOKIE_SECRET'].filter((key) =>
  Boolean(process.env[key]?.trim()),
);

console.log('=== Deploy preflight ===');
console.log(
  stagingVars.length === 0
    ? 'Staging gate: disabled (public launch — no STAGING_* env vars locally)'
    : `Staging gate: ENABLED locally via ${stagingVars.join(', ')}`,
);

if (stagingVars.length > 0) {
  console.warn('[warn] For public launch, remove STAGING_PASSWORD and STAGING_COOKIE_SECRET from Vercel.');
} else {
  console.log('[ok] No local staging gate variables detected.');
}
