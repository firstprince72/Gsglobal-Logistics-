import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default('Staff'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staffMembers = pgTable('staff_members', {
  id: serial('id').primaryKey(),
  emailKey: text('email_key').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('staff'), // 'staff' | 'manager' | 'admin'
  active: boolean('active').notNull().default(true),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shipments = pgTable('shipments', {
  id: text('id').primaryKey(), // Waybill ID e.g. E31401135221
  accountType: text('account_type').notNull().default('Walk-in'), // 'Walk-in' | 'Corporates'
  accountNumber: text('account_number').notNull().default(''),
  sender: text('sender').notNull(),
  sphone: text('sphone').notNull(),
  receiver: text('receiver').notNull(),
  rphone: text('rphone').notNull(),
  receiverEmail: text('receiver_email').notNull().default(''),
  originState: text('origin_state').notNull(),
  originLga: text('origin_lga').notNull(),
  destState: text('dest_state').notNull(),
  destLga: text('dest_lga').notNull(),
  address: text('address').notNull(),
  receiverCity: text('receiver_city').notNull().default(''),
  receiverCountry: text('receiver_country').notNull().default('Nigeria'),
  deliveryCity: text('delivery_city').notNull().default(''),
  deliveryTown: text('delivery_town').notNull().default(''),
  flyerNo: text('flyer_no').notNull().default(''),
  packaging: text('packaging').notNull().default('Box'),
  deliveryType: text('delivery_type').notNull().default('Standard'),
  boxCrating: text('box_crating').notNull().default('None'),
  pieces: integer('pieces').notNull().default(1),
  item: text('item').notNull().default('Parcel'),
  kg: text('kg').notNull().default('1'),
  allowAckCopy: boolean('allow_ack_copy').notNull().default(false),
  service: text('service').notNull().default('Standard'), // 'Standard' | 'Express'
  declaredValue: integer('declared_value').notNull().default(0),
  onforwardingCharge: integer('onforwarding_charge').notNull().default(0),
  insuranceCharge: integer('insurance_charge').notNull().default(0),
  cratingCharge: integer('crating_charge').notNull().default(0),
  fuelSurcharge: integer('fuel_surcharge').notNull().default(0),
  demandSurcharge: integer('demand_surcharge').notNull().default(0),
  otherSurcharge: integer('other_surcharge').notNull().default(0),
  serviceCharge: integer('service_charge').notNull().default(0),
  discount: integer('discount').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  vat: integer('vat').notNull().default(0),
  fee: integer('fee').notNull().default(0), // Total Amount
  status: integer('status').notNull().default(0), // 0..6
  source: text('source').notNull().default('online'), // 'online' | 'staff'
  createdLabel: text('created_label').notNull(),
  podImage: text('pod_image'),
  receivedBy: text('received_by'),
  podNote: text('pod_note'),
  podTimestamp: text('pod_timestamp'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shipmentEvents = pgTable('shipment_events', {
  id: serial('id').primaryKey(),
  shipmentId: text('shipment_id')
    .notNull()
    .references(() => shipments.id, { onDelete: 'cascade' }),
  statusLabel: text('status_label').notNull(),
  timeLabel: text('time_label').notNull(),
  locationNote: text('location_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const manifests = pgTable('manifests', {
  id: text('id').primaryKey(), // e.g. TRIP-...
  vehicle: text('vehicle').notNull(),
  driver: text('driver').notNull(),
  destState: text('dest_state').notNull(),
  status: text('status').notNull().default('Open'), // 'Open' | 'Dispatched' | 'Arrived'
  timeLabel: text('time_label').notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const manifestShipments = pgTable('manifest_shipments', {
  id: serial('id').primaryKey(),
  manifestId: text('manifest_id')
    .notNull()
    .references(() => manifests.id, { onDelete: 'cascade' }),
  shipmentId: text('shipment_id')
    .notNull()
    .references(() => shipments.id, { onDelete: 'cascade' }),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull().default(''),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const bookingRequests = pgTable('booking_requests', {
  id: text('id').primaryKey(), // e.g. REQ-XXXXXXXX
  sender: text('sender').notNull(),
  sphone: text('sphone').notNull(),
  originState: text('origin_state').notNull(),
  originLga: text('origin_lga').notNull(),
  receiver: text('receiver').notNull(),
  rphone: text('rphone').notNull(),
  receiverEmail: text('receiver_email').notNull().default(''),
  address: text('address').notNull(),
  receiverCity: text('receiver_city').notNull().default(''),
  destState: text('dest_state').notNull(),
  destLga: text('dest_lga').notNull().default(''),
  pieces: integer('pieces').notNull().default(1),
  packaging: text('packaging').notNull().default('Box'),
  item: text('item').notNull().default('Parcel'),
  estimatedKg: text('estimated_kg').notNull().default('1'),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('pending'), // 'pending' | 'billed' | 'cancelled'
  waybillId: text('waybill_id'),
  createdLabel: text('created_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const smsNotifications = pgTable('sms_notifications', {
  id: serial('id').primaryKey(),
  shipmentId: text('shipment_id')
    .notNull()
    .references(() => shipments.id, { onDelete: 'cascade' }),
  statusCode: integer('status_code').notNull(),
  statusLabel: text('status_label').notNull(),
  recipientName: text('recipient_name').notNull(),
  recipientPhone: text('recipient_phone').notNull(),
  messageBody: text('message_body').notNull(),
  provider: text('provider').notNull().default('twilio'), // 'twilio' | 'webhook'
  deliveryStatus: text('delivery_status').notNull().default('queued'),
  externalSid: text('external_sid').notNull().default(''),
  errorDetail: text('error_detail').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shipmentsRelations = relations(shipments, ({ many }) => ({
  events: many(shipmentEvents),
  manifestLinks: many(manifestShipments),
  notifications: many(smsNotifications),
}));

export const shipmentEventsRelations = relations(shipmentEvents, ({ one }) => ({
  shipment: one(shipments, {
    fields: [shipmentEvents.shipmentId],
    references: [shipments.id],
  }),
}));

export const smsNotificationsRelations = relations(smsNotifications, ({ one }) => ({
  shipment: one(shipments, {
    fields: [smsNotifications.shipmentId],
    references: [shipments.id],
  }),
}));

export const manifestsRelations = relations(manifests, ({ many }) => ({
  items: many(manifestShipments),
}));

export const manifestShipmentsRelations = relations(manifestShipments, ({ one }) => ({
  manifest: one(manifests, {
    fields: [manifestShipments.manifestId],
    references: [manifests.id],
  }),
  shipment: one(shipments, {
    fields: [manifestShipments.shipmentId],
    references: [shipments.id],
  }),
}));
