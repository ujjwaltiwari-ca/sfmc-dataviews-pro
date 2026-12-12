/** ISO date when schema reference content was last audited against SFMC documentation. */
export const SCHEMA_LAST_REVIEWED = '2026-12-12';

/**
 * December 2026: every core data view's field list was run through Marketing Cloud's
 * own query validation (Query Studio Check Query) in a live account.
 * _ReconcilableDispositionView could not be checked (not provisioned in that account).
 */
export const SCHEMA_VERIFICATION_NOTE =
  'Field names checked against a live Marketing Cloud account in December 2026.';

export const SCHEMA_DISCLAIMER =
  'Field definitions are curated from official Salesforce documentation and established practitioner sources. SFMC behavior varies by business unit, stack, and release — always validate in your tenant before production use.';
