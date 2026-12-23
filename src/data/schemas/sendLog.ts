import type { DataViewTable } from './types.js';
import { field, rel } from './helpers.js';

/** Default fields of the SendLog data extension template. Anything else is added by the account. */
export const sendLogDataViews: DataViewTable[] = [
  {
    name: 'SendLog',
    description:
      'The six default fields of the SendLog data extension template. Your copy may have a different name and extra columns that your team added.',
    category: 'SendLog',
    fields: [
      field('JobID', 'Number', 'Email send job ID.', {
        isNullable: true,
        relatesTo: [rel('_Job', 'JobID'), rel('_Sent', 'JobID')],
      }),
      field('ListID', 'Number', 'List used for the send.', {
        isNullable: true,
        relatesTo: [rel('_Sent', 'ListID')],
      }),
      field('BatchID', 'Number', 'Batch within the send job.', {
        isNullable: true,
        relatesTo: [rel('_Sent', 'BatchID')],
      }),
      field('SubID', 'Number', 'Subscriber ID. Matches SubscriberID on the tracking views.', {
        isNullable: true,
        relatesTo: [rel('_Sent', 'SubscriberID'), rel('_Subscribers', 'SubscriberID')],
      }),
      field('TriggeredSendID', 'Text', 'Triggered send identifier. Empty for standard sends.', {
        length: 36,
        isNullable: true,
      }),
      field('ErrorCode', 'Number', 'Error code when the send to this subscriber failed.', {
        isNullable: true,
      }),
    ],
  },
];
