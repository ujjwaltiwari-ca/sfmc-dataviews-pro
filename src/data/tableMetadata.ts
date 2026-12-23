/** Retention windows and practitioner warnings per SFMC system data view. */

export const TABLE_RETENTION: Readonly<Record<string, string>> = {
  _Sent: '6 months',
  _Open: '6 months',
  _Click: '6 months',
  _Bounce: '6 months',
  _Complaint: '6 months',
  _FTAF: '6 months',
  _SurveyResponse: '6 months',
  _Job: '6 months',
  _Unsubscribe: '6 months',
  _Subscribers: 'Current records',
  _ListSubscribers: 'Current records',
  _BusinessUnitUnsubscribes: 'Current records',
  _EnterpriseAttribute: 'Current records',
  _AutomationInstance: '6 months',
  _AutomationActivityInstance: '6 months',
  _SMSMessageTracking: 'Indefinite',
  _SMSSubscriptionLog: 'Over 6 months',
  _MobileAddress: 'Current records',
  _ReconcilableDispositionView: '7 days',
};

export const TABLE_KNOWN_LIMITATIONS: Readonly<Record<string, readonly string[]>> = {
  _Sent: [
    'There is no EmailName column. Join _Job on JobID to get the email name.',
    "Preview and test sends are included — join _Job and filter ISNULL(Category, '') != 'Test Send Emails' for production metrics.",
    'Data is retained for approximately 6 months.',
  ],
  _Open: [
    'IsUnique = 1 marks the first open for a subscriber on a send. It does not remove opens made by bots or by email apps that load images automatically.',
    'Apple Mail Privacy Protection loads images for the reader, so it records opens for emails nobody read.',
  ],
  _Click: [
    'Use IsUnique = 1 to count unique clicks per subscriber per send, not total raw clicks.',
    'Data is retained for approximately 6 months.',
  ],
  _Bounce: [
    'Join to _Sent on all four engagement keys (JobID, ListID, BatchID, SubscriberID) for send-level bounce analysis.',
    'BounceCategory has other values besides Hard bounce and Soft bounce, such as Block bounce. Run SELECT DISTINCT to see yours.',
    'IsFalseBounce = 1 means a delivery receipt arrived after a bounce was recorded.',
    'Data is retained for approximately 6 months.',
  ],
  _Complaint: [
    'Spam complaints arrive via ISP feedback loops and typically trigger an automatic unsubscribe.',
    'Use the four-key join to _Sent when attributing complaints to a specific deployment.',
    'Pair with _Unsubscribe and _Subscribers.Status for full consent and deliverability analysis.',
    'Data is retained for approximately 6 months.',
  ],
  _Unsubscribe: [
    'Records unsubscribe events, not current subscription status — use _Subscribers or _ListSubscribers for current state.',
    'Join to _Sent on all four engagement keys to identify which send preceded the opt-out.',
    'Data is retained for approximately 6 months.',
  ],
  _BusinessUnitUnsubscribes: [
    'Snapshot of BU-level unsubscribes — not an event log. No EventDate column.',
    'Salesforce documents this view for the parent account only. The date column is UnsubDateUTC, in UTC.',
  ],
  _ListSubscribers: [
    'Status reflects current list membership, not status at the time of a historical send.',
    'ListID is part of the primary key — always filter by list when reporting on a specific audience.',
    'Join _Subscribers on SubscriberID for global lifecycle dates and email address.',
  ],
  _JourneyActivity: [
    'Only email activities populate JourneyActivityObjectID — WAIT and MULTICRITERIADECISION steps will not join to _Sent.',
    'Filter ActivityType when building send attribution queries to avoid null join rows.',
    'JourneyActivityObjectID maps to TriggererSendDefinitionObjectID on _Sent and _Job.',
  ],
  _AutomationActivityInstance: [
    'JobID is populated only for send-type activities — null for Query, Script, and Import steps.',
    'ActivityType 300 indicates a SQL Query activity; check ActivityInstanceStatusDetails for errors.',
    'Keeps 6 months of runs. Times are in UTC, so compare them with GETUTCDATE().',
    'When Pathfinder bridges to _Sent via JobID, verify in Query Studio that the ID matches the email send job — not a separate automation execution ID.',
  ],
  _SMSSubscriptionLog: [
    'SubscriptionDefinitionID joins to KeywordID on _SMSMessageTracking for keyword-level opt-in history.',
    'MobileNumber is stored without a + prefix — normalize before comparing to external lists.',
  ],
  _UndeliverableSMS: [
    'Numbers on this view are held from SMS sends after repeated delivery failures.',
    'Join MobileNumber to _SMSMessageTracking.Mobile for send-level failure diagnostics.',
  ],
  _MobileAddress: [
    'MobileConnect contact view — column names require underscore prefixes (e.g. _MobileNumber).',
    'Salesforce does not document this view, so it can change without notice.',
  ],
  _PushAddress: [
    'MobilePush device registration records — _DeviceID is the join key to _PushTag. Column names start with an underscore, so alias them before writing to a data extension.',
    'Not all accounts have MobilePush enabled; the view may return zero rows.',
  ],
  _PushTag: [
    'Tag assignments for push devices — join to _PushAddress on _DeviceID. Column names start with an underscore, so alias them before writing to a data extension.',
    'Tags are account-specific strings configured in MobilePush administration.',
  ],
  _FTAF: [
    'Forward To A Friend events use TransactionTime instead of EventDate for the event timestamp.',
    'Uses the standard four-key engagement grain (JobID, ListID, BatchID, SubscriberID).',
    'Data is retained for approximately 6 months.',
  ],
  _SurveyResponse: [
    'One row per answer option — pivot or aggregate when reporting at the respondent level.',
    'IsUnique is a Number field on this view, not Boolean — verify before filtering.',
    'Data is retained for approximately 6 months.',
  ],
  _Coupon: [
    'Holds coupon definitions, not redemptions. Many accounts have no rows in this view.',
    'Check row count before building production automations that depend on it.',
  ],
  _SocialNetworkTracking: [
    'Legacy Social Forward tracking — deprecated for most modern SFMC accounts.',
    'Prefer Journey and standard email tracking views for current social attribution.',
  ],
  _SocialNetworkImpressions: [
    'Legacy social impression counts — limited to older Social Forward implementations.',
    'May return zero rows if Social Forward was never enabled in the account.',
  ],
  _ReconcilableDispositionView: [
    'Keeps only 7 days of data, and only exists in accounts set up for transactional reconciliation.',
    'Not a substitute for _Sent or SendLog when building campaign metrics.',
  ],
  _MobileLineAddressContactSubscriptionView: [
    'GroupConnect LINE messaging view — only populated when LINE is configured in the account.',
    'Field availability varies by GroupConnect deployment region.',
  ],
  _MobileLineOrphanContactView: [
    'GroupConnect orphan contacts without a linked subscriber — LINE channel only.',
    'Use for hygiene when LINE contacts fail to match All Subscribers.',
  ],
  SendLog: [
    'SendLog is a data extension you create from a template, not a system data view. Your copy may have a different name and extra columns.',
    'These are the template’s default fields. Any others, such as journey name or offer code, are ones your team added.',
    'SubID holds the subscriber ID. Join it to SubscriberID on the tracking views, along with JobID, ListID and BatchID.',
    'It only records sends made after it was created. It cannot be backfilled.',
  ],
  _Subscribers: [
    'The Status field reflects current status, not the status at the time of a send.',
    'In a child business unit, plain _Subscribers returns only that business unit’s subscribers. Use Ent._Subscribers to read everyone. In the parent account, leave Ent. off.',
  ],
  _Job: [
    'EmailName may differ from what subscribers received if the email was modified after the send.',
    'TriggeredSendCustomerKey is null for standard sends — only populated for triggered sends.',
    'Data is retained for approximately 6 months.',
  ],
  _Journey: [
    'Does not reflect Interaction Studio (now Marketing Cloud Personalization) journeys.',
    'Filter on JourneyStatus and VersionID — republished journeys create new version rows.',
  ],
  _AutomationInstance: [
    'Keeps 6 months of runs. Times are in UTC, so compare them with GETUTCDATE().',
    'A run appears once for each email address that gets its notifications. Count DISTINCT AutomationInstanceID, not rows.',
    'Does not record automations that have never run — only instances of execution.',
  ],
  _EnterpriseAttribute: [
    'Columns are dynamic per tenant. Only the _SubscriberID field is universal — all profile attribute columns vary by account configuration.',
    'The attributes live in the parent account. Plain _EnterpriseAttribute fails in a child business unit. Ent._EnterpriseAttribute worked when I tested it, although Salesforce documents the view as parent only.',
  ],
  _SMSMessageTracking: [
    'Mobile numbers are stored in the Mobile column without a + prefix — normalize before comparing to external lists.',
    'Filter CreateDateTime or ActionDateTime early — the view retains data indefinitely and unbounded scans time out.',
    'JBDefinitionID and JBActivityID join to _Journey and _JourneyActivity for Journey SMS attribution.',
  ],
};

export function getTableRetention(tableName: string): string | undefined {
  return TABLE_RETENTION[tableName];
}

export function getKnownLimitations(tableName: string): readonly string[] {
  return TABLE_KNOWN_LIMITATIONS[tableName] ?? [];
}
