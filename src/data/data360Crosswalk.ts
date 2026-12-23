/**
 * Where each SFMC (Marketing Cloud Engagement) data view lands in Data 360.
 *
 * Sources (reviewed December 2026):
 * - Salesforce: Marketing Cloud Engagement Contact, Engagement, and Campaigns & Journeys
 *   starter bundle mappings (Data 360 DMO mapping guide).
 * - Salesforce: Event detection in the MCE data model, key differences with Marketing on Core.
 * - Salesforce: Email Engagement, Message Engagement, Contact Point Email DMO references.
 *
 * Only mappings Salesforce publishes for the starter bundles are marked "bundle". Anything
 * else is labelled as partial, custom or none, with the reason. Always validate in your org:
 * bundle versions and the newer Marketing on Core model change field and value names.
 */

export type CrosswalkStatus = 'bundle' | 'partial' | 'custom' | 'none';

export interface CrosswalkDmo {
  label: string;
  /** Object API name as used in Data 360 SQL. Omitted where it varies by data model version. */
  apiName?: string;
}

export interface CrosswalkFieldMap {
  mce: string;
  d360: string;
  note?: string;
}

export interface CrosswalkEntry {
  view: string;
  status: CrosswalkStatus;
  /** One-line summary shown on cards and in the index table. */
  summary: string;
  dmos: CrosswalkDmo[];
  /** Starter bundle data stream(s) that carry this data. */
  streams?: string[];
  /** How rows are told apart inside a shared DMO. */
  filter?: string;
  fields?: CrosswalkFieldMap[];
  gaps?: string[];
  notes?: string[];
  /** Optional Data 360 SQL sketch. Always validate names and values in your org. */
  exampleSql?: string;
}

export const DATA360_REVIEWED = 'December 2026';
export const DATA360_REVIEWED_ISO = '2026-12-23';

/** What was checked against a live org, and what wasn't. */
export const DATA360_VERIFICATION =
  'Object names were checked in a live Marketing Cloud Next org on 12 December 2026, and the worked examples on the translator page ran there without errors. Other translations have not been run, so test yours in Query Editor. Field API names were checked against Salesforce’s Data 360 DMO reference on 23 December 2026. The two models differ: in Marketing Cloud Next, Email Engagement uses different fields (Bulk Email Message instead of Engagement Publication, a send status instead of Is Test Send, Flow Element Run instead of Market Journey Activity). Action values come from Salesforce documentation.';

/** How email engagement differs in a Marketing Cloud Next org (checked in a live org). */
const MC_NEXT_EMAIL_NOTE =
  'In Marketing Cloud Next the send is ssot__BulkEmailMessageId__c (Bulk Email Message), journey steps are ssot__FlowElementRunId__c (Flow Element Run), and test sends carry their own send status (TEST_SENT) on ssot__EmailRecipientSendStatus__c. A test send in a live MC Next org recorded SEND_STATUS with TEST_SENT, then an OPEN row, with no Individual ID.';

export const CROSSWALK_STATUS_LABEL: Record<CrosswalkStatus, string> = {
  bundle: 'Mapped by starter bundle',
  partial: 'Partly mapped',
  custom: 'Custom data stream',
  none: 'No direct equivalent',
};

export const DATA360_SOURCES: { label: string; url: string }[] = [
  {
    label: 'Marketing Cloud Engagement: Engagement mappings',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-mce-engagement.html',
  },
  {
    label: 'Marketing Cloud Engagement: Contact mappings',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-mce-contact.html',
  },
  {
    label: 'Marketing Cloud Engagement: Campaigns and Journeys mappings',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-mce-campaigns.html',
  },
  {
    label: 'Event detection: MCE data model vs Marketing on Core',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-mce-eventdetectiondifferences-in-datamodel.html',
  },
  {
    label: 'Email Engagement DMO reference',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-email-engagement-dmo.html',
  },
  {
    label: 'Message Engagement DMO reference',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-message-engagement-dmo.html',
  },
  {
    label: 'Contact Point Email DMO reference',
    url: 'https://developer.salesforce.com/docs/data/data-cloud-dmo-mapping/guide/c360dm-contact-point-email-dmo.html',
  },
];

const EMAIL_ENGAGEMENT: CrosswalkDmo = {
  label: 'Email Engagement',
  apiName: 'ssot__EmailEngagement__dlm',
};
const MESSAGE_ENGAGEMENT: CrosswalkDmo = {
  label: 'Message Engagement',
  apiName: 'ssot__MessageEngagement__dlm',
};
const INDIVIDUAL: CrosswalkDmo = { label: 'Individual', apiName: 'ssot__Individual__dlm' };

/** Fields every Email Engagement event row carries from the starter bundle. */
const EMAIL_EVENT_FIELDS: CrosswalkFieldMap[] = [
  {
    mce: 'SubscriberKey',
    d360: 'Individual (ssot__IndividualId__c)',
    note: 'Subscriber Key becomes the Individual ID. Join to Individual or Unified Individual for profile data.',
  },
  { mce: 'EventDate', d360: 'Engagement Date Time (ssot__EngagementDateTm__c)' },
  {
    mce: 'JobID',
    d360: 'Engagement Publication (ssot__EngagementPublicationId__c)',
    note: 'The send job arrives as an Email Publication record. Validate the value in your org before relying on it in joins.',
  },
];

function emailEventSql(action: string, extraSelect = ''): string {
  return `-- Data 360 SQL sketch for the MCE connector bundle. Check action values in your org.
-- For Marketing Cloud Next, use the translator on DataViews.pro.
SELECT
  ee.ssot__IndividualId__c      AS subscriber_key,
  ee.ssot__EngagementDateTm__c  AS event_date,
  ee.ssot__EngagementPublicationId__c AS publication_id${extraSelect}
FROM ssot__EmailEngagement__dlm ee
WHERE ee.ssot__EngagementChannelActionId__c = '${action}'
  AND ee.ssot__EngagementDateTm__c >= CURRENT_DATE - INTERVAL '30' DAY`;
}

export const DATA360_CROSSWALK: CrosswalkEntry[] = [
  {
    view: '_Sent',
    status: 'bundle',
    summary: 'Email Engagement, send events',
    dmos: [EMAIL_ENGAGEMENT],
    streams: ['SFMC Email Engagement Send'],
    filter:
      "Engagement Channel Action = 'Send'. In the Marketing on Core model: SEND_STATUS with Email Recipient Send Status = SENT.",
    fields: [
      ...EMAIL_EVENT_FIELDS,
      { mce: '_Job.EmailID', d360: 'Engagement Asset (ssot__EngagementAssetId__c)' },
      { mce: '_Job.EmailSubject', d360: 'Subject Line Text (ssot__SubjectLineTxt__c)' },
    ],
    gaps: [
      'ListID, BatchID and TriggererSendDefinitionObjectID are not in the published bundle mapping. Add them as custom mappings if you need them.',
      'The numeric SubscriberID has no place in the standard model. Use Subscriber Key.',
    ],
    notes: [
      MC_NEXT_EMAIL_NOTE,
      'Test sends are flagged on the row (Is Test Send, or Email Recipient Send Status = TEST_SENT in the newer model) instead of filtering on _Job.TestEmailAddr or Category.',
    ],
    exampleSql: emailEventSql('Send'),
  },
  {
    view: '_Open',
    status: 'bundle',
    summary: 'Email Engagement, open events',
    dmos: [EMAIL_ENGAGEMENT],
    streams: ['SFMC Email Engagement Open'],
    filter: "Engagement Channel Action = 'Open' (OPEN in the Marketing on Core model).",
    fields: EMAIL_EVENT_FIELDS,
    gaps: [
      'IsUnique is not mapped by default. Salesforce’s own Data 360 report package tells you to add an Is Unique mapping to the open and click streams by hand.',
    ],
    notes: [
      MC_NEXT_EMAIL_NOTE,'Bot and machine opens are not separated for you. Apply the same care you would in MCE.'],
    exampleSql: emailEventSql('Open'),
  },
  {
    view: '_Click',
    status: 'bundle',
    summary: 'Email Engagement, click events',
    dmos: [EMAIL_ENGAGEMENT],
    streams: ['SFMC Email Engagement Click'],
    filter: "Engagement Channel Action = 'Click' (CLICK in the Marketing on Core model).",
    fields: EMAIL_EVENT_FIELDS,
    gaps: [
      'URL, LinkName and LinkContent are not in the published bundle mapping. The DMO has Link URL (ssot__LinkURL__c), Link Name (ssot__LinkName__c) and Resolved URL (ssot__ResolvedURL__c) fields you can map them to.',
      'IsUnique needs a manual mapping, as for opens.',
    ],
    exampleSql: emailEventSql('Click'),
    notes: [MC_NEXT_EMAIL_NOTE],
  },
  {
    view: '_Bounce',
    status: 'bundle',
    summary: 'Email Engagement, bounce events',
    dmos: [EMAIL_ENGAGEMENT, { label: 'Engagement Topic', apiName: 'ssot__EngagementTopic__dlm' }],
    streams: ['SFMC Email Engagement Bounce'],
    filter: "Engagement Channel Action = 'Bounce' (BOUNCE in the Marketing on Core model).",
    fields: [
      ...EMAIL_EVENT_FIELDS,
      {
        mce: 'BounceType / BounceCategory',
        d360: 'Engagement Topic: Email Bounce Type',
        note: 'Bounce type lands on a related Engagement Topic record, not on the engagement row.',
      },
    ],
    gaps: [
      'SMTPCode, SMTPBounceReason and BounceSubcategory are not in the published mapping. The DMO itself has Email Bounce Type, Bounce Reason Text and Is False Bounce fields that custom mappings can fill.',
    ],
    notes: [MC_NEXT_EMAIL_NOTE],
  },
  {
    view: '_Unsubscribe',
    status: 'bundle',
    summary: 'Email Engagement, opt-out events',
    dmos: [EMAIL_ENGAGEMENT],
    streams: ['SFMC Email Engagement Unsubscribe'],
    filter: "Engagement Channel Action = 'Opt Out' (UNSUBSCRIBE in the Marketing on Core model).",
    fields: EMAIL_EVENT_FIELDS,
    notes: [
      MC_NEXT_EMAIL_NOTE,
      'An unsubscribe event is history, not consent. Model current consent separately (for example Contact Point Consent) before you use it to suppress sends.',
    ],
  },
  {
    view: '_Complaint',
    status: 'bundle',
    summary: 'Email Engagement, complaint events',
    dmos: [EMAIL_ENGAGEMENT],
    streams: ['SFMC Email Engagement Complaint'],
    filter: "Engagement Channel Action = 'Complaint' (COMPLAINT in the Marketing on Core model).",
    fields: EMAIL_EVENT_FIELDS,
    gaps: ['Domain is not in the published mapping. Add it as a custom mapping if you track complaints by mailbox provider. The DMO also has a Complaint Source Name field.'],
    notes: [MC_NEXT_EMAIL_NOTE],
  },
  {
    view: '_Job',
    status: 'bundle',
    summary: 'Bulk Email Message in MC Next (Email Publication with the MCE connector)',
    dmos: [
      { label: 'Email Publication', apiName: 'ssot__EmailPublication__dlm' },
      { label: 'Email Template', apiName: 'ssot__EmailTemplate__dlm' },
    ],
    streams: ['SFMC Email Publication', 'SFMC Email Template'],
    fields: [
      { mce: 'JobID', d360: 'Email Publication Id (primary key)' },
      { mce: 'JobType', d360: 'Engagement Publication Type' },
      { mce: 'JobStatus', d360: 'Engagement Publication Status' },
      { mce: 'FromEmail', d360: 'From Address' },
      { mce: 'SendClassification', d360: 'Send Classification' },
      { mce: 'EmailName', d360: 'Email Template: Name' },
    ],
    gaps: [
      'Delivery timing fields (SchedTime, PickupTime, DeliveredTime) and IP or domain details are not in the published mapping.',
    ],
    notes: [
      'In Marketing Cloud Next each email send is a Bulk Email Message (ssot__BulkEmailMessage__dlm) with Name, Subject, From Name, From Address and Scheduled Date fields.',
    ],
  },
  {
    view: '_Subscribers',
    status: 'partial',
    summary: 'Individual and Contact Point Email',
    dmos: [INDIVIDUAL, { label: 'Contact Point Email', apiName: 'ssot__ContactPointEmail__dlm' }],
    streams: ['SFMC Subscriber', 'SFMC Contact Point Email'],
    fields: [
      { mce: 'SubscriberKey', d360: 'Individual Id, and Party on Contact Point Email' },
      { mce: 'EmailAddress', d360: 'Contact Point Email: Email Address (ssot__EmailAddress__c)' },
      { mce: 'Domain', d360: 'Contact Point Email: Email Domain' },
    ],
    gaps: [
      'Status (Active, Held, Bounced, Unsubscribed) is not in the published mapping. Decide how consent and deliverability status will be modelled before you migrate suppression logic.',
      'DateJoined, DateUnsubscribed and DateUndeliverable are not mapped.',
    ],
    notes: [
      'The SFMC Subscriber stream reads All Contacts and skips subscribers that aren’t active. The Contact Point Email stream reads All Subscribers in every status. Counts will differ, and that is expected.',
    ],
  },
  {
    view: '_Journey',
    status: 'bundle',
    summary: 'Marketing Journey',
    dmos: [{ label: 'Marketing Journey', apiName: 'ssot__MarketingJourney__dlm' }],
    streams: ['SFMC Journey'],
    fields: [
      { mce: 'VersionID', d360: 'Id (one row per journey version)' },
      { mce: 'JourneyName', d360: 'Name' },
      { mce: 'JourneyStatus', d360: 'Status' },
      { mce: 'VersionNumber', d360: 'Version Number' },
    ],
    notes: [
      'Salesforce documents a second Marketing Journey object (std__MarketingJourneyDmo__dlm) for the newer data model. Check which one your org populates before writing SQL.',
    ],
  },
  {
    view: '_JourneyActivity',
    status: 'bundle',
    summary: 'Market Journey Activity',
    dmos: [{ label: 'Market Journey Activity', apiName: 'ssot__MarketJourneyActivity__dlm' }],
    streams: ['SFMC Journey Activity'],
    notes: [
      'Email Engagement rows carry a Market Journey Activity reference, which replaces the _Sent.TriggererSendDefinitionObjectID → JourneyActivityObjectID join.',
      'Salesforce’s mapping page calls this object Marketing Journey Activity, and a separate object has that name (ssot__MarketingJourneyActivity__dlm). The mapped fields match Market Journey Activity. Check which one has rows in your org.',
    ],
  },
  {
    view: '_SMSMessageTracking',
    status: 'bundle',
    summary: 'Message Engagement (SMS)',
    dmos: [MESSAGE_ENGAGEMENT],
    streams: ['Mobile Connect bundle streams (SMS MT, MO, delivery receipts)'],
    filter:
      'Engagement Channel Action: Sent, Delivered, Undelivered (SEND_STATUS, DELIVERED, UNDELIVERED in the Marketing on Core model).',
    fields: [
      { mce: 'SubscriberKey', d360: 'Individual (ssot__IndividualId__c)' },
      { mce: 'MessageID', d360: 'Engagement Asset' },
      { mce: 'ConversationID', d360: 'Session' },
      { mce: 'IsValid', d360: 'Is Valid' },
      { mce: 'KeywordID', d360: 'Keyword Text (ssot__KeywordText__c)', note: 'Holds the keyword text, not the MCE keyword ID. ssot__KeywordTxt__c is the deprecated version of this field.' },
    ],
  },
  {
    view: '_UndeliverableSMS',
    status: 'partial',
    summary: 'Undelivered events in Message Engagement',
    dmos: [MESSAGE_ENGAGEMENT],
    notes: [
      'There is no list of undeliverable numbers as such. Derive it from Undelivered events, or keep the status on Contact Point Phone.',
    ],
  },
  {
    view: '_SMSSubscriptionLog',
    status: 'partial',
    summary: 'Opt-in and opt-out events in Message Engagement',
    dmos: [MESSAGE_ENGAGEMENT],
    filter: "Engagement Channel Action = 'Opt In' / 'Opt Out' (SUBSCRIBE / UNSUBSCRIBE in Marketing on Core).",
    notes: ['As with email, an opt-out event is not a consent record. Model consent explicitly.'],
  },
  {
    view: '_MobileSubscription',
    status: 'partial',
    summary: 'Consent on Contact Point Consent, events in Message Engagement',
    dmos: [
      { label: 'Contact Point Consent', apiName: 'ssot__ContactPointConsent__dlm' },
      MESSAGE_ENGAGEMENT,
    ],
    notes: [
      'There is no keyword-level subscription table. Keep the current opt-in state per phone number and purpose on Contact Point Consent, and read the history from opt-in and opt-out events.',
      'Keywords do not carry over as objects. Map each keyword you still need to a data use purpose before you migrate.',
    ],
  },
  {
    view: '_ChatMessagingSubscription',
    status: 'partial',
    summary: 'Consent on Contact Point Consent, per messaging channel',
    dmos: [{ label: 'Contact Point Consent', apiName: 'ssot__ContactPointConsent__dlm' }],
    notes: [
      'WhatsApp and other chat channels are contact points in Data 360. Opt-in state belongs on Contact Point Consent, one record per number, channel and purpose.',
      'Check which messaging contact point streams your org has before you plan the mapping. Validate in your org.',
    ],
  },
  {
    view: '_MobileAddress',
    status: 'bundle',
    summary: 'Contact Point Phone',
    dmos: [{ label: 'Contact Point Phone', apiName: 'ssot__ContactPointPhone__dlm' }],
    streams: ['SFMC Contact Point Phone'],
    fields: [
      { mce: '_MobileNumber', d360: 'Formatted E164 Phone Number and Telephone Number' },
      { mce: '_CountryCode', d360: 'Country' },
      { mce: '_City / _State / _ZipCode', d360: 'City Name, State Province Text, Postal Code Text' },
    ],
  },
  {
    view: '_PushAddress',
    status: 'bundle',
    summary: 'Contact Point App and Device',
    dmos: [
      { label: 'Contact Point App', apiName: 'ssot__ContactPointApp__dlm' },
      { label: 'Device', apiName: 'ssot__Device__dlm' },
    ],
    streams: ['SFMC Contact Point App'],
    fields: [
      { mce: '_DeviceID', d360: 'Device: Device ID' },
      { mce: '_Platform / _PlatformVersion', d360: 'Device: OS Name, OS Version' },
      { mce: '_APID', d360: 'Contact Point App: Software Application' },
    ],
    notes: ['Push engagement (sends, opens) lands in Device Application Engagement.'],
  },
  {
    view: '_PushTag',
    status: 'none',
    summary: 'No standard equivalent',
    dmos: [],
    notes: ['Bring tags in through a custom data stream if segments depend on them.'],
  },
  {
    view: '_ListSubscribers',
    status: 'none',
    summary: 'Segments and communication subscriptions',
    dmos: [],
    notes: [
      'MC Next has no publication lists. Rebuild list membership as segments. The closest thing to a list-level opt-in is a communication subscription, which stores consent for each contact point and channel.',
    ],
  },
  {
    view: '_BusinessUnitUnsubscribes',
    status: 'custom',
    summary: 'Model as business-unit consent',
    dmos: [],
    notes: [
      'Not in the starter bundle. Decide how per-BU opt-outs map to consent before migrating, because suppression mistakes are the costliest migration bug.',
    ],
  },
  {
    view: '_EnterpriseAttribute',
    status: 'custom',
    summary: 'Profile attributes via a data extension stream',
    dmos: [INDIVIDUAL],
    notes: ['Export the attributes to a data extension and ingest it, then map to Individual or a custom DMO.'],
  },
  {
    view: '_AutomationInstance',
    status: 'none',
    summary: 'Operational MCE data, no Data 360 equivalent',
    dmos: [],
    notes: ['Automation Studio run history stays in MCE. MC Next orchestration runs on Salesforce Flow, with its own monitoring.'],
  },
  {
    view: '_AutomationActivityInstance',
    status: 'none',
    summary: 'Operational MCE data, no Data 360 equivalent',
    dmos: [],
  },
  {
    view: '_FTAF',
    status: 'none',
    summary: 'Legacy feature, nothing to migrate',
    dmos: [],
  },
  {
    view: '_Coupon',
    status: 'none',
    summary: 'No standard equivalent',
    dmos: [],
    notes: ['Ingest coupon assignments through a data extension stream if they matter for segmentation.'],
  },
  {
    view: '_SurveyResponse',
    status: 'custom',
    summary: 'Custom data stream',
    dmos: [],
  },
  {
    view: '_SocialNetworkImpressions',
    status: 'none',
    summary: 'Legacy social forwarding, nothing to migrate',
    dmos: [],
  },
  {
    view: '_SocialNetworkTracking',
    status: 'none',
    summary: 'Legacy social forwarding, nothing to migrate',
    dmos: [],
  },
  {
    view: '_ReconcilableDispositionView',
    status: 'custom',
    summary: 'Custom data stream if you rely on it',
    dmos: [],
  },
  {
    view: '_MobileLineAddressContactSubscriptionView',
    status: 'none',
    summary: 'No standard equivalent',
    dmos: [],
  },
  {
    view: '_MobileLineOrphanContactView',
    status: 'none',
    summary: 'No standard equivalent',
    dmos: [],
  },
];

const BY_VIEW = new Map(DATA360_CROSSWALK.map((entry) => [entry.view, entry]));

/** Crosswalk for a data view (Ent. prefix ignored). SendLog and synchronized DEs get a generic entry. */
export function getCrosswalk(viewName: string, category?: string): CrosswalkEntry | null {
  const name = viewName.replace(/^Ent\./, '');
  const direct = BY_VIEW.get(name);
  if (direct) return direct;
  if (category === 'SendLog') {
    return {
      view: name,
      status: 'custom',
      summary: 'Data extension stream',
      dmos: [],
      notes: [
        'SendLog is a data extension, so ingest it with a Marketing Cloud data extension data stream and map it to Email Engagement or a custom DMO.',
      ],
    };
  }
  if (category === 'Synchronized') {
    return {
      view: name,
      status: 'custom',
      summary: 'Use the Salesforce CRM connector instead',
      dmos: [],
      notes: [
        'Synchronized data extensions copy CRM objects into MCE. In Data 360, read the objects straight from the Salesforce CRM connector and its starter bundles.',
      ],
    };
  }
  return null;
}
