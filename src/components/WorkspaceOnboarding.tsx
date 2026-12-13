import { ArrowRightLeft, GitBranch, Mail, UserSearch, X } from 'lucide-react';
import { track } from '../utils/analytics';
import { openData360Translator } from '../utils/translatorEvents';
import { TrustLine } from './TrustLine';
import {
  ONBOARDING_INTENTS,
  type OnboardingIntent,
  type OnboardingIntentId,
} from '../constants/onboardingIntents';

const INTENT_ICONS: Record<OnboardingIntentId, typeof UserSearch> = {
  'find-subscriber': UserSearch,
  'measure-send': Mail,
  'audit-journey': GitBranch,
};

type WorkspaceOnboardingProps = {
  onSelectIntent: (intent: OnboardingIntent) => void;
  onDismiss: () => void;
};

export function WorkspaceOnboarding({ onSelectIntent, onDismiss }: WorkspaceOnboardingProps) {
  return (
    <section
      className="mb-5 rounded-xl border border-sky-200/70 bg-gradient-to-br from-sky-50/90 via-white to-violet-50/50 px-4 py-5 shadow-sm dark:border-sky-900/40 dark:from-slate-900/80 dark:via-slate-950/60 dark:to-violet-950/30 sm:px-5"
      aria-label="Get started"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg">
            What are you trying to find out?
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Pick a starting point — we&apos;ll open the right tables and a starter template in the
            SQL workspace.
          </p>
          <TrustLine className="mt-2" />
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-lg border border-slate-200/80 bg-white/80 p-1.5 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:text-slate-200"
          aria-label="Dismiss get started guide"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {ONBOARDING_INTENTS.map((intent) => {
          const Icon = INTENT_ICONS[intent.id];
          return (
            <button
              key={intent.id}
              type="button"
              onClick={() => onSelectIntent(intent)}
              className="group flex flex-col rounded-lg border border-slate-200/80 bg-white/90 px-4 py-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-sky-400/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 dark:border-slate-700/80 dark:bg-slate-900/70 dark:hover:border-sky-500/40"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100 text-sky-700 transition-colors group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-950/60 dark:text-sky-300 dark:group-hover:bg-sky-600 dark:group-hover:text-white">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {intent.title}
              </span>
              <span className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {intent.description}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-col gap-3 rounded-lg border border-violet-200/80 bg-gradient-to-r from-violet-50 to-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-violet-900/50 dark:from-violet-950/40 dark:to-slate-950/60">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Moving to Marketing Cloud Next?</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Paste an MCE query and get a Data 360 version with every change explained, or see where every data view
            lands.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              track('d360_translator_open', { from: 'onboarding' });
              openData360Translator({ from: 'onboarding' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:from-violet-700 hover:to-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden />
            Translate my SQL
          </button>
          <a
            href="/data-360/"
            onClick={() => track('d360_crosswalk_link', { from: 'onboarding' })}
            className="inline-flex items-center rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-50 dark:border-violet-900 dark:bg-slate-900 dark:text-violet-200"
          >
            Data 360 crosswalk
          </a>
        </div>
      </div>
    </section>
  );
}
