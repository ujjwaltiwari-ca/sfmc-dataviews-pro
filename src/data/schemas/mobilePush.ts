import type { DataViewTable } from './types.js';
import { field, rel } from './helpers.js';

const PUSH_DEVICE = [rel('_PushAddress', '_DeviceID'), rel('_PushTag', '_DeviceID')];

/**
 * MobilePush channel — device registration and tags.
 * Column names start with an underscore; alias them (e.g. _DeviceID AS DeviceID)
 * before writing results to a data extension. Names verified with Check Query
 * against a live account in December 2026.
 */
export const mobilePushDataViews: DataViewTable[] = [
  {
    name: '_PushAddress',
    description:
      'MobilePush device registrations: device and contact IDs, platform, opt-in state and push tokens. Column names start with an underscore.',
    category: 'Mobile',
    fields: [
      field('_DeviceID', 'Text', 'Unique device identifier for the MobilePush endpoint.', {
        length: 200,
        isPrimaryKey: true,
        relatesTo: PUSH_DEVICE,
      }),
      field('_ContactID', 'Number', 'Contact Builder contact ID for the device owner.'),
      field('_APID', 'Text', 'MobilePush application ID.', { isNullable: true }),
      field('_Status', 'Text', 'Device registration status.', { isNullable: true }),
      field('_Source', 'Text', 'Where the registration came from.', { isNullable: true }),
      field('_SourceObjectId', 'Text', 'ID of the source object that created the record.', { isNullable: true }),
      field('_Platform', 'Text', 'Device operating system (for example iOS or Android).', { isNullable: true }),
      field('_PlatformVersion', 'Text', 'Operating system version.', { isNullable: true }),
      field('_Alias', 'Text', 'Alias set by the app for the device.', { isNullable: true }),
      field('_OptOutStatusID', 'Number', 'Opt-out status code.', { isNullable: true }),
      field('_OptOutMethodID', 'Number', 'How the device opted out.', { isNullable: true }),
      field('_OptOutDate', 'Date', 'When the device opted out of push.', { isNullable: true }),
      field('_OptInStatusID', 'Number', 'Opt-in status code.', { isNullable: true }),
      field('_OptInMethodID', 'Number', 'How the device opted in.', { isNullable: true }),
      field('_OptInDate', 'Date', 'When the device opted in to push.', { isNullable: true }),
      field('_Channel', 'Text', 'Channel the registration belongs to.', { isNullable: true }),
      field('_CreatedDate', 'Date', 'When the record was created.'),
      field('_CreatedBy', 'Number', 'User or process that created the record.', { isNullable: true }),
      field('_ModifiedDate', 'Date', 'When the record was last updated.', { isNullable: true }),
      field('_ModifiedBy', 'Number', 'User or process that last updated the record.', { isNullable: true }),
      field('_City', 'Text', 'City reported for the device owner.', { isNullable: true }),
      field('_State', 'Text', 'State or province reported for the device owner.', { isNullable: true }),
      field('_ZipCode', 'Text', 'Postal code reported for the device owner.', { isNullable: true }),
      field('_FirstName', 'Text', 'First name reported for the device owner.', { isNullable: true }),
      field('_LastName', 'Text', 'Last name reported for the device owner.', { isNullable: true }),
      field('_UTCOffset', 'Decimal', 'Device UTC offset.', { isNullable: true }),
      field('_IsHonorDST', 'Boolean', 'Whether daylight saving time is applied.', { isNullable: true }),
      field('_SystemToken', 'Text', 'Push token issued by the operating system.', { isNullable: true }),
      field('_ProviderToken', 'Text', 'Push token issued by the push provider.', { isNullable: true }),
      field('_Badge', 'Number', 'Last known badge count.', { isNullable: true }),
      field('_LocationEnabled', 'Boolean', 'Whether location services are enabled for the app.', {
        isNullable: true,
      }),
      field('_TimeZone', 'Text', 'Device time zone.', { isNullable: true }),
      field('_Device', 'Text', 'Device model.', { isNullable: true }),
      field('_HardwareId', 'Text', 'Hardware identifier when the SDK provides it.', { isNullable: true }),
      field('_DeviceType', 'Text', 'Device type.', { isNullable: true }),
    ],
  },
  {
    name: '_PushTag',
    description:
      'Tags assigned to MobilePush devices for audience segmentation. Column names start with an underscore.',
    category: 'Mobile',
    fields: [
      field('_DeviceID', 'Text', 'Device the tag is applied to.', {
        length: 200,
        isPrimaryKey: true,
        relatesTo: PUSH_DEVICE,
      }),
      field('_APID', 'Text', 'MobilePush application ID the tag belongs to.', { isNullable: true }),
      field('_Value', 'Text', 'The tag value.', { isPrimaryKey: true }),
      field('_CreatedDate', 'Date', 'When the tag was assigned.'),
      field('_CreatedBy', 'Number', 'User or process that assigned the tag.', { isNullable: true }),
      field('_ModifiedDate', 'Date', 'When the tag assignment last changed.', { isNullable: true }),
      field('_ModifiedBy', 'Number', 'User or process that last changed the tag.', { isNullable: true }),
    ],
  },
];
