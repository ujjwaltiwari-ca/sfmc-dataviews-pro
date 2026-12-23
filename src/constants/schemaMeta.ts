/** ISO date when schema reference content was last audited against SFMC documentation. */
export const SCHEMA_LAST_REVIEWED = '2026-12-23';

/**
 * 23 December 2026: Marketing Cloud's own query validation (Query Studio Check Query) accepted
 * every column of 30 of the 31 views, all 28 templates, every guide query and every distinct
 * join Pathfinder builds between those views. _ReconcilableDispositionView could not be checked
 * (not provisioned in that account).
 */
export const SCHEMA_VERIFICATION_NOTE =
  'On 23 December 2026, Marketing Cloud accepted every column of 30 of the 31 data views, all 28 templates and every guide query in a live account. _ReconcilableDispositionView is not available in that account, so it follows Salesforce documentation only.';

export const SCHEMA_DISCLAIMER =
  'Field definitions are curated from official Salesforce documentation and established practitioner sources. SFMC behavior varies by business unit, stack, and release — always validate in your tenant before production use.';
