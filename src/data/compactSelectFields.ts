/**
 * Essential SELECT columns for common Pathfinder combos (Essential columns mode).
 */

/**
 * Shared email tracking event columns (_Sent, _Open, _Click, etc.) in Essential columns mode:
 * who, which send, and when. The four-key join grain stays in the ON clause.
 */
export const ENGAGEMENT_EVENT_COMPACT_FIELDS = ['SubscriberKey', 'JobID', 'EventDate'] as const;

const ENGAGEMENT_SET = new Set<string>(ENGAGEMENT_EVENT_COMPACT_FIELDS);

export const COMPACT_SELECT_FIELDS_BY_TABLE: Record<string, readonly string[]> = {
  _Sent: [...ENGAGEMENT_EVENT_COMPACT_FIELDS, 'TriggeredSendCustomerKey'],
  _Open: ENGAGEMENT_EVENT_COMPACT_FIELDS,
  _Click: [...ENGAGEMENT_EVENT_COMPACT_FIELDS, 'URL', 'LinkName'],
  _Bounce: [
    ...ENGAGEMENT_EVENT_COMPACT_FIELDS,
    'BounceCategory',
    'BounceSubcategory',
    'SMTPBounceReason',
  ],
  _Complaint: ENGAGEMENT_EVENT_COMPACT_FIELDS,
  _Unsubscribe: ENGAGEMENT_EVENT_COMPACT_FIELDS,
  _Job: [
    'JobID',
    'EmailName',
    'EmailSubject',
    'FromName',
    'FromEmail',
    'DeliveredTime',
    'Category',
  ],
  _Subscribers: [
    'SubscriberKey',
    'EmailAddress',
    'Status',
    'DateJoined',
    'DateUnsubscribed',
    'BounceCount',
  ],
  _ListSubscribers: [
    'ListID',
    'ListName',
    'SubscriberKey',
    'EmailAddress',
    'Status',
    'CreatedDate',
    'DateUnsubscribed',
  ],
  _Journey: ['VersionID', 'JourneyName', 'VersionNumber', 'JourneyStatus', 'LastPublishedDate'],
  _JourneyActivity: ['VersionID', 'ActivityID', 'ActivityName', 'ActivityType'],
  _SMSMessageTracking: [
    'Mobile',
    'SubscriberKey',
    'Name',
    'Sent',
    'Delivered',
    'Undelivered',
    'ActionDateTime',
    'SMSStandardStatusCodeId',
    'Description',
  ],
  _SMSSubscriptionLog: [
    'MobileNumber',
    'SubscriberKey',
    'SubscriptionDefinitionID',
    'OptInStatusID',
    'OptInDate',
    'OptOutStatusID',
    'OptOutDate',
  ],
  _UndeliverableSMS: ['MobileNumber', 'Undeliverable', 'BounceCount', 'FirstBounceDate', 'HoldDate'],
  _MobileAddress: ['_MobileNumber', '_ContactID', '_CountryCode', '_Status', '_FirstName', '_LastName'],
  _PushAddress: ['_DeviceID', '_ContactID', '_APID', '_Platform', '_OptInStatusID', '_OptOutStatusID'],
  _MobileSubscription: [
    '_MobileNumber',
    '_SubscriptionDefinitionID',
    '_OptInStatusID',
    '_OptInDate',
    '_OptOutStatusID',
    '_OptOutDate',
  ],
  _ChatMessagingSubscription: [
    '_MobileNumber',
    '_ChannelId',
    '_ChannelType',
    '_OptinStatusID',
    '_OptinDate',
    '_OptOutStatusID',
    '_OptOutDate',
  ],
};

const COMPACT_ALLOWED = new Map<string, Set<string>>(
  Object.entries(COMPACT_SELECT_FIELDS_BY_TABLE).map(([table, fields]) => [
    table,
    new Set(fields),
  ]),
);

const BEHAVIORAL_TRACKING_FOR_COMPACT = new Set([
  '_Sent',
  '_Open',
  '_Click',
  '_Bounce',
  '_Complaint',
  '_Unsubscribe',
]);

/** Returns true when a field should appear in compact SELECT mode. */
export function isCompactSelectFieldAllowed(tableName: string, fieldName: string): boolean {
  const allowed = COMPACT_ALLOWED.get(tableName);
  if (allowed) {
    return allowed.has(fieldName);
  }
  if (BEHAVIORAL_TRACKING_FOR_COMPACT.has(tableName)) {
    return ENGAGEMENT_SET.has(fieldName);
  }
  return true;
}
