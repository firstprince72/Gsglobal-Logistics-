export interface TrackingEvent {
  s: string;
  t: string;
  l: string;
}

export type AccountType = 'Walk-in' | 'Corporates';

export interface Shipment {
  id: string;
  accountType: AccountType;
  accountNumber: string;
  sender: string;
  sphone: string;
  receiver: string;
  rphone: string;
  receiverEmail: string;
  os: string;
  ol: string;
  ds: string;
  dl: string;
  addr: string;
  receiverCity: string;
  receiverCountry: string;
  deliveryCity: string;
  deliveryTown: string;
  flyerNo: string;
  packaging: string;
  deliveryType: string;
  boxCrating: string;
  pieces: number;
  item: string;
  kg: string;
  allowAckCopy: boolean;
  svc: 'Standard' | 'Express';
  declaredValue: number;
  onforwardingCharge: number;
  insuranceCharge: number;
  cratingCharge: number;
  fuelSurcharge: number;
  demandSurcharge: number;
  otherSurcharge: number;
  serviceCharge: number;
  discount: number;
  paymentMethod: string;
  vat: number;
  fee: number;
  status: number;
  src: 'online' | 'staff';
  created: string;
  ev: TrackingEvent[];
  pod?: string;
  rby?: string;
  podn?: string;
  podt?: string;
}

export interface PublicTracking {
  id: string;
  receiver: string;
  os: string;
  ol: string;
  ds: string;
  dl: string;
  deliveryCity: string;
  deliveryTown: string;
  packaging: string;
  deliveryType: string;
  pieces: number;
  kg: string;
  svc: string;
  status: number;
  created: string;
  ev: TrackingEvent[];
  pod?: string;
  rby?: string;
  podn?: string;
  podt?: string;
}

export interface Manifest {
  id: string;
  v: string;
  d: string;
  to: string;
  ids: string[];
  st: 'Open' | 'Dispatched' | 'Arrived';
  t: string;
}

export type StaffRole = 'staff' | 'manager' | 'admin';

export interface StaffMember {
  emailKey: string;
  email: string;
  name: string;
  role: StaffRole;
  active: boolean;
}

export interface StaffProfile {
  uid: string;
  email: string;
  name: string;
  role: StaffRole;
}

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface RouteIntelResult {
  summary: string;
  sources: GroundedSource[];
  origin: string;
  destination: string;
}

export interface SmsNotification {
  id: number;
  shipmentId: string;
  statusCode: number;
  statusLabel: string;
  recipientName: string;
  recipientPhone: string;
  messageBody: string;
  provider: 'twilio' | 'webhook';
  deliveryStatus: string;
  externalSid: string;
  errorDetail: string;
  createdAt: string;
}

export interface NotificationOverview {
  twilioConfigured: boolean;
  webhookConfigured: boolean;
  twilioCallbackPath: string;
  inboundWebhookPath: string;
  logs: SmsNotification[];
}

export interface BookingRequest {
  id: string;
  sender: string;
  sphone: string;
  originState: string;
  originLga: string;
  receiver: string;
  rphone: string;
  receiverEmail: string;
  address: string;
  receiverCity: string;
  destState: string;
  destLga: string;
  pieces: number;
  packaging: string;
  item: string;
  estimatedKg: string;
  notes: string;
  status: 'pending' | 'billed' | 'cancelled';
  waybillId?: string;
  createdLabel: string;
  createdAt: string;
}
