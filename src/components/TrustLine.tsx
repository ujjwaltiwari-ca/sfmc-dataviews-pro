import { ShieldCheck } from 'lucide-react';

/** Why the reference can be trusted, shown near the top of the workspace. */
export function TrustLine({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-start gap-1.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-300 ${className}`}>
      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        Field names checked against a live Marketing Cloud account, and Data 360 names in a live Marketing Cloud Next
        org, in December 2026. Free, no sign-in, nothing you paste leaves your browser.
      </span>
    </p>
  );
}
