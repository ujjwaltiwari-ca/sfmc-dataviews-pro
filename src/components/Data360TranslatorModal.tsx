import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowRightLeft, Check, Copy, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  TRANSLATOR_TARGET_LABEL,
  translateMceSqlToData360,
  type TranslatorNoteKind,
  type TranslatorTarget,
} from '../utils/data360Translator';
import { track } from '../utils/analytics';

const TRANSLATOR_EXAMPLE_SQL = `SELECT
    s.SubscriberKey,
    s.JobID,
    s.EventDate AS SentEventDate,
    o.EventDate AS OpenEventDate
FROM _Sent AS s
LEFT JOIN _Open AS o
    ON s.JobID = o.JobID
    AND s.ListID = o.ListID
    AND s.BatchID = o.BatchID
    AND s.SubscriberID = o.SubscriberID
WHERE s.EventDate >= DATEADD(day, -30, GETDATE())
  AND EXISTS (SELECT 1 FROM _Job j WHERE j.JobID = s.JobID AND ISNULL(j.Category, '') != 'Test Send Emails')`;

const NOTE_STYLE: Record<TranslatorNoteKind, { label: string; className: string }> = {
  check: {
    label: 'Check',
    className: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900',
  },
  mapped: {
    label: 'Mapped',
    className: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900',
  },
  dropped: {
    label: 'Dropped',
    className: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  },
};

type Data360TranslatorModalProps = {
  isOpen: boolean;
  initialSql: string;
  sandboxSql?: string;
  onClose: () => void;
};

export function Data360TranslatorModal({ isOpen, initialSql, sandboxSql, onClose }: Data360TranslatorModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState(initialSql.trim() ? initialSql : TRANSLATOR_EXAMPLE_SQL);
  const [copied, setCopied] = useState(false);
  const [target, setTarget] = useState<TranslatorTarget>('next');

  useFocusTrap(dialogRef, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  const result = useMemo(() => translateMceSqlToData360(input, target), [input, target]);
  const order: TranslatorNoteKind[] = ['check', 'mapped', 'dropped'];
  const notes = [...result.notes].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));

  if (!isOpen) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.sql);
      setCopied(true);
      track('d360_translate_copy', { tables: result.tables.length, target });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  const buttonClass =
    'rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center p-2 sm:items-center sm:p-4" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        aria-label="Close the Data 360 translator"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-violet-50/90 to-white px-5 py-4 dark:border-slate-800 dark:from-violet-950/40 dark:to-slate-950">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-700 dark:text-violet-300">
              MCE to Data 360
            </p>
            <h2 id={titleId} className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              Translate MCE SQL to Data 360 SQL
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Paste a query that reads data views. You get a Data 360 sketch and a list of what to check. Runs in your
              browser; nothing is sent anywhere.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-2 lg:overflow-hidden">
          <div className="flex min-h-[16rem] flex-col border-b border-slate-200 p-4 lg:border-b-0 lg:border-r dark:border-slate-800">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">MCE SQL</span>
              {sandboxSql && sandboxSql.trim() ? (
                <button type="button" className={buttonClass} onClick={() => setInput(sandboxSql)}>
                  Use my sandbox query
                </button>
              ) : null}
              <button type="button" className={buttonClass} onClick={() => setInput(TRANSLATOR_EXAMPLE_SQL)}>
                Example: _Sent + _Open
              </button>
              <button type="button" className={buttonClass} onClick={() => setInput('')}>
                Clear
              </button>
            </div>
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              spellCheck={false}
              aria-label="MCE SQL to translate"
              placeholder="SELECT s.SubscriberKey FROM _Sent s WHERE s.EventDate >= DATEADD(day, -7, GETDATE())"
              className="min-h-[14rem] flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex min-h-0 flex-col p-4 lg:overflow-y-auto">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <ArrowRightLeft className="h-3.5 w-3.5 text-violet-600" aria-hidden />
                Data 360 SQL
              </span>
              <div role="radiogroup" aria-label="Target data model" className="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-slate-700">
                {(['next', 'bundle'] as TranslatorTarget[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={target === option}
                    onClick={() => setTarget(option)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      target === option
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {TRANSLATOR_TARGET_LABEL[option]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={copy}
                disabled={result.isEmpty}
                className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
              >
                {copied ? <Check className="h-3 w-3" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="max-h-[22rem] min-h-[8rem] shrink-0 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed text-slate-100">
              <code>{result.sql}</code>
            </pre>

            {result.tables.length > 0 ? (
              <div className="mt-3">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Where each data view went</h3>
                <ul className="mt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {result.tables.map((table) => (
                    <li key={`${table.view}-${table.alias}`}>
                      <code className="font-mono">{table.view}</code> → {table.dmo ? <code className="font-mono">{table.dmo}</code> : null}{' '}
                      <span className="text-slate-500">({table.label})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {notes.length > 0 ? (
              <div className="mt-3">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">What changed and what to check</h3>
                <ul className="mt-1 space-y-1.5">
                  {notes.map((note) => (
                    <li key={`${note.kind}-${note.text}`} className="flex gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      <span className={`mt-0.5 h-fit shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${NOTE_STYLE[note.kind].className}`}>
                        {NOTE_STYLE[note.kind].label}
                      </span>
                      <span>{note.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
              Marketing Cloud Next names were checked in a live MC Next org (December 2026). Connector names come from
              Salesforce’s Data 360 DMO reference. See{' '}
              <a href="/data-360/" className="font-medium text-violet-700 underline dark:text-violet-300">
                the crosswalk
              </a>{' '}
              for every data view, or{' '}
              <a href="/mce-to-data-360/" className="font-medium text-violet-700 underline dark:text-violet-300">
                worked examples
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
