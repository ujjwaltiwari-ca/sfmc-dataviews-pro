import { ArrowRightLeft, Sparkles } from 'lucide-react';
import { track } from '../utils/analytics';
import { openData360Translator } from '../utils/translatorEvents';
import { TrustLine } from './TrustLine';

type CanvasHeroProps = {
  onStartWithSent?: () => void;
  onFocusSearch?: () => void;
};

export function CanvasHero({ onStartWithSent, onFocusSearch }: CanvasHeroProps) {
  return (
    <section
      className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      aria-label="Workspace introduction"
    >
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-violet-200/70 bg-gradient-to-br from-violet-50/90 to-white px-3 py-3 sm:px-4 dark:border-violet-900/50 dark:from-violet-950/40 dark:to-slate-950/60">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
            Moving to Marketing Cloud Next?
          </p>
          <h2 className="mt-0.5 text-sm font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[15px]">
            Take your SFMC SQL to Data 360
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Paste an MCE query and get a Data 360 version, with every change explained. Or see where every data view
            lands.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              track('d360_translator_open', { from: 'hero' });
              openData360Translator({ from: 'hero' });
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:from-violet-700 hover:to-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 sm:text-sm"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden />
            Translate my SQL
          </button>
          <a
            href="/data-360/"
            onClick={() => track('d360_crosswalk_link', { from: 'hero' })}
            className="inline-flex items-center justify-center rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-800 shadow-sm transition-all duration-200 hover:border-violet-300 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40 dark:border-violet-900 dark:bg-slate-900 dark:text-violet-200 dark:hover:bg-slate-800 sm:text-sm"
          >
            Data 360 crosswalk
          </a>
        </div>
      </div>
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200/60 bg-white/60 px-3 py-3 sm:px-4 dark:border-slate-800/60 dark:bg-slate-950/50">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
            I write MCE SQL
          </p>
          <h2 className="mt-0.5 text-sm font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[15px]">
            SFMC data views, joins and Query Studio–ready SQL
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Select tables below, trace join paths, copy the SQL. Free, no sign-in.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartWithSent}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-br from-cyan-600 to-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:from-cyan-700 hover:to-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50 sm:text-sm"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Start with _Sent
          </button>
          <button
            type="button"
            onClick={onFocusSearch}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 sm:text-sm"
          >
            Search fields
          </button>
        </div>
      </div>
      <TrustLine className="sm:col-span-2" />
    </section>
  );
}
