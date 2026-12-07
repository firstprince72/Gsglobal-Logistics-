import { desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  bookingRequests,
  manifestShipments,
  manifests,
  shipmentEvents,
  shipments,
  smsNotifications,
  staffMembers,
} from './schema.ts';
import {
  CRATING_FEES,
  FLOW,
  calculateChargeTotals,
  calculateDeliveryFee,
  formatNigeriaNow,
} from '../data/nigeriaLgas.ts';

export interface TrackingEventDTO {
  s: string;
  t: string;
  l: string;
}

export interface ShipmentDTO {
  id: string;
  accountType: 'Walk-in' | 'Corporates';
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
  ev: TrackingEventDTO[];
  pod?: string;
  rby?: string;
  podn?: string;
  podt?: string;
}

export interface PublicTrackingDTO {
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
  ev: TrackingEventDTO[];
  pod?: string;
  rby?: string;
  podn?: string;
  podt?: string;
}

export interface ManifestDTO {
  id: string;
  v: string;
  d: string;
  to: string;
  ids: string[];
  st: 'Open' | 'Dispatched' | 'Arrived';
  t: string;
}

export interface StaffMemberDTO {
  emailKey: string;
  email: string;
  name: string;
  role: 'staff' | 'manager' | 'admin';
  active: boolean;
}

function mapShipmentRow(
  row: typeof shipments.$inferSelect,
  events: (typeof shipmentEvents.$inferSelect)[],
): ShipmentDTO {
  return {
    id: row.id,
    accountType: row.accountType === 'Corporates' ? 'Corporates' : 'Walk-in',
    accountNumber: row.accountNumber ?? '',
    sender: row.sender,
    sphone: row.sphone,
    receiver: row.receiver,
    rphone: row.rphone,
    receiverEmail: row.receiverEmail ?? '',
    os: row.originState,
    ol: row.originLga,
    ds: row.destState,
    dl: row.destLga,
    addr: row.address,
    receiverCity: row.receiverCity || row.destLga,
    receiverCountry: row.receiverCountry || 'Nigeria',
    deliveryCity: row.deliveryCity || row.destState,
    deliveryTown: row.deliveryTown || row.destLga,
    flyerNo: row.flyerNo ?? '',
    packaging: row.packaging || 'Box',
    deliveryType: row.deliveryType || row.service || 'Standard',
    boxCrating: row.boxCrating || 'None',
    pieces: row.pieces || 1,
    item: row.item,
    kg: row.kg,
    allowAckCopy: Boolean(row.allowAckCopy),
    svc: row.service === 'Express' ? 'Express' : 'Standard',
    declaredValue: row.declaredValue ?? 0,
    onforwardingCharge: row.onforwardingCharge ?? 0,
    insuranceCharge: row.insuranceCharge ?? 0,
    cratingCharge: row.cratingCharge ?? 0,
    fuelSurcharge: row.fuelSurcharge ?? 0,
    demandSurcharge: row.demandSurcharge ?? 0,
    otherSurcharge: row.otherSurcharge ?? 0,
    serviceCharge: row.serviceCharge || row.fee,
    discount: row.discount ?? 0,
    paymentMethod: row.paymentMethod || 'Cash',
    vat: row.vat ?? 0,
    fee: row.fee,
    status: row.status,
    src: row.source === 'staff' ? 'staff' : 'online',
    created: row.createdLabel,
    ev: events.map((e) => ({
      s: e.statusLabel,
      t: e.timeLabel,
      l: e.locationNote,
    })),
    pod: row.podImage ?? undefined,
    rby: row.receivedBy ?? undefined,
    podn: row.podNote ?? undefined,
    podt: row.podTimestamp ?? undefined,
  };
}

export async function generateUniqueWaybillId(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const digits = Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join('');
    const candidate = `E${digits}`;
    const existing = await db
      .select({ id: shipments.id })
      .from(shipments)
      .where(eq(shipments.id, candidate))
      .limit(1);
    if (existing.length === 0) return candidate;
  }
  throw new Error('Could not allocate unique waybill number.');
}

export async function getPublicTrackingById(waybillId: string): Promise<PublicTrackingDTO | null> {
  try {
    const rows = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, waybillId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const events = await db
      .select()
      .from(shipmentEvents)
      .where(eq(shipmentEvents.shipmentId, waybillId))
      .orderBy(shipmentEvents.id);

    return {
      id: row.id,
      receiver: row.receiver,
      os: row.originState,
      ol: row.originLga,
      ds: row.destState,
      dl: row.destLga,
      deliveryCity: row.deliveryCity || row.destState,
      deliveryTown: row.deliveryTown || row.destLga,
      packaging: row.packaging || 'Box',
      deliveryType: row.deliveryType || row.service,
      pieces: row.pieces || 1,
      kg: row.kg,
      svc: row.service,
      status: row.status,
      created: row.createdLabel,
      ev: events.map((e) => ({
        s: e.statusLabel,
        t: e.timeLabel,
        l: e.locationNote,
      })),
      pod: row.podImage ?? undefined,
      rby: row.receivedBy ?? undefined,
      podn: row.podNote ?? undefined,
      podt: row.podTimestamp ?? undefined,
    };
  } catch (error) {
    console.error('Database query failed in getPublicTrackingById:', error);
    throw new Error('Failed to load shipment tracking details.', { cause: error });
  }
}

export interface CreateShipmentInput {
  accountType?: 'Walk-in' | 'Corporates';
  accountNumber?: string;
  sender: string;
  sphone: string;
  receiver: string;
  rphone: string;
  receiverEmail?: string;
  os: string;
  ol: string;
  ds: string;
  dl: string;
  addr: string;
  receiverCity?: string;
  receiverCountry?: string;
  deliveryCity?: string;
  deliveryTown?: string;
  flyerNo?: string;
  packaging?: string;
  deliveryType?: string;
  boxCrating?: string;
  pieces?: number;
  item: string;
  kg: string;
  allowAckCopy?: boolean;
  svc: 'Standard' | 'Express';
  declaredValue?: number;
  onforwardingCharge?: number;
  insuranceCharge?: number;
  cratingCharge?: number;
  fuelSurcharge?: number;
  demandSurcharge?: number;
  otherSurcharge?: number;
  serviceCharge?: number;
  discount?: number;
  paymentMethod?: string;
  vat?: number;
  src: 'online' | 'staff';
}

export async function createShipmentRecord(input: CreateShipmentInput): Promise<ShipmentDTO> {
  try {
    const id = await generateUniqueWaybillId();
    const createdLabel = formatNigeriaNow();
    const pieces = Math.max(1, Math.round(Number(input.pieces) || 1));
    const accountType: 'Walk-in' | 'Corporates' =
      input.accountType === 'Corporates' ? 'Corporates' : 'Walk-in';
    const accountNumber = input.accountNumber ?? '';
    const receiverEmail = input.receiverEmail ?? '';
    const receiverCity = input.receiverCity || input.dl;
    const receiverCountry = input.receiverCountry || 'Nigeria';
    const deliveryCity = input.deliveryCity || input.ds;
    const deliveryTown = input.deliveryTown || input.dl;
    const flyerNo = input.flyerNo ?? '';
    const packaging = input.packaging || 'Box';
    const deliveryType = input.deliveryType || input.svc;
    const boxCrating = input.boxCrating || 'None';
    const allowAckCopy = Boolean(input.allowAckCopy);
    const paymentMethod = input.paymentMethod || 'Cash';

    const baseServiceFee = calculateDeliveryFee({
      kg: input.kg,
      pieces,
      originState: input.os,
      originLga: input.ol,
      destState: input.ds,
      destLga: input.dl,
      service: input.svc,
    });

    const declaredValue = Math.max(0, Math.round(Number(input.declaredValue) || 0));
    const defaultInsurance = declaredValue > 0 ? Math.max(500, Math.round(declaredValue * 0.015)) : 0;
    const defaultCrating = CRATING_FEES[boxCrating] ?? 0;

    // For unauthenticated online bookings, compute authoritative charges server-side;
    // authenticated staff can supply custom surcharges, discounts, and overrides.
    const charges =
      input.src === 'staff'
        ? calculateChargeTotals({
            declaredValue,
            onforwardingCharge: input.onforwardingCharge ?? 0,
            insuranceCharge: input.insuranceCharge ?? defaultInsurance,
            cratingCharge: input.cratingCharge ?? defaultCrating,
            fuelSurcharge: input.fuelSurcharge ?? 0,
            demandSurcharge: input.demandSurcharge ?? 0,
            otherSurcharge: input.otherSurcharge ?? 0,
            serviceCharge:
              input.serviceCharge !== undefined ? input.serviceCharge : baseServiceFee,
            discount: input.discount ?? 0,
            vat: input.vat,
          })
        : calculateChargeTotals({
            declaredValue,
            onforwardingCharge: 0,
            insuranceCharge: defaultInsurance,
            cratingCharge: defaultCrating,
            fuelSurcharge: 0,
            demandSurcharge: 0,
            otherSurcharge: 0,
            serviceCharge: baseServiceFee,
            discount: 0,
          });

    const initialLocation = `${input.ol}, ${input.os}`;

    await db.transaction(async (tx) => {
      await tx.insert(shipments).values({
        id,
        accountType,
        accountNumber,
        sender: input.sender,
        sphone: input.sphone,
        receiver: input.receiver,
        rphone: input.rphone,
        receiverEmail,
        originState: input.os,
        originLga: input.ol,
        destState: input.ds,
        destLga: input.dl,
        address: input.addr,
        receiverCity,
        receiverCountry,
        deliveryCity,
        deliveryTown,
        flyerNo,
        packaging,
        deliveryType,
        boxCrating,
        pieces,
        item: input.item || 'Parcel',
        kg: input.kg || '1',
        allowAckCopy,
        service: input.svc,
        declaredValue: charges.declaredValue,
        onforwardingCharge: charges.onforwardingCharge,
        insuranceCharge: charges.insuranceCharge,
        cratingCharge: charges.cratingCharge,
        fuelSurcharge: charges.fuelSurcharge,
        demandSurcharge: charges.demandSurcharge,
        otherSurcharge: charges.otherSurcharge,
        serviceCharge: charges.serviceCharge,
        discount: charges.discount,
        paymentMethod,
        vat: charges.vat,
        fee: charges.totalAmount,
        status: 0,
        source: input.src,
        createdLabel,
      });

      await tx.insert(shipmentEvents).values({
        shipmentId: id,
        statusLabel: FLOW[0],
        timeLabel: createdLabel,
        locationNote: initialLocation,
      });
    });

    return {
      id,
      accountType,
      accountNumber,
      sender: input.sender,
      sphone: input.sphone,
      receiver: input.receiver,
      rphone: input.rphone,
      receiverEmail,
      os: input.os,
      ol: input.ol,
      ds: input.ds,
      dl: input.dl,
      addr: input.addr,
      receiverCity,
      receiverCountry,
      deliveryCity,
      deliveryTown,
      flyerNo,
      packaging,
      deliveryType,
      boxCrating,
      pieces,
      item: input.item || 'Parcel',
      kg: input.kg || '1',
      allowAckCopy,
      svc: input.svc,
      declaredValue: charges.declaredValue,
      onforwardingCharge: charges.onforwardingCharge,
      insuranceCharge: charges.insuranceCharge,
      cratingCharge: charges.cratingCharge,
      fuelSurcharge: charges.fuelSurcharge,
      demandSurcharge: charges.demandSurcharge,
      otherSurcharge: charges.otherSurcharge,
      serviceCharge: charges.serviceCharge,
      discount: charges.discount,
      paymentMethod,
      vat: charges.vat,
      fee: charges.totalAmount,
      status: 0,
      src: input.src,
      created: createdLabel,
      ev: [{ s: FLOW[0], t: createdLabel, l: initialLocation }],
    };
  } catch (error) {
    console.error('Database write failed in createShipmentRecord:', error);
    throw new Error('Failed to create waybill.', { cause: error });
  }
}

export async function listAllShipments(): Promise<ShipmentDTO[]> {
  try {
    const rows = await db
      .select()
      .from(shipments)
      .orderBy(desc(shipments.createdAt), desc(shipments.id));

    if (rows.length === 0) return [];

    const allEvents = await db
      .select()
      .from(shipmentEvents)
      .orderBy(shipmentEvents.id);

    const eventsByShipment = new Map<string, (typeof shipmentEvents.$inferSelect)[]>();
    for (const ev of allEvents) {
      const list = eventsByShipment.get(ev.shipmentId) ?? [];
      list.push(ev);
      eventsByShipment.set(ev.shipmentId, list);
    }

    return rows.map((row) => mapShipmentRow(row, eventsByShipment.get(row.id) ?? []));
  } catch (error) {
    console.error('Database query failed in listAllShipments:', error);
    throw new Error('Failed to load shipments.', { cause: error });
  }
}

export async function updateShipmentStatusRecord(
  id: string,
  nextStatus: number,
  locationNote: string,
): Promise<ShipmentDTO | null> {
  try {
    const existingRows = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    if (existing.status !== nextStatus) {
      const timeLabel = formatNigeriaNow();
      await db.transaction(async (tx) => {
        await tx
          .update(shipments)
          .set({ status: nextStatus, updatedAt: new Date() })
          .where(eq(shipments.id, id));

        await tx.insert(shipmentEvents).values({
          shipmentId: id,
          statusLabel: FLOW[nextStatus] ?? FLOW[0],
          timeLabel,
          locationNote,
        });
      });
    }

    const updatedRows = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, id))
      .limit(1);
    const events = await db
      .select()
      .from(shipmentEvents)
      .where(eq(shipmentEvents.shipmentId, id))
      .orderBy(shipmentEvents.id);

    return updatedRows[0] ? mapShipmentRow(updatedRows[0], events) : null;
  } catch (error) {
    console.error('Database update failed in updateShipmentStatusRecord:', error);
    throw new Error('Failed to update shipment status.', { cause: error });
  }
}

export async function updateShipmentPodRecord(
  id: string,
  payload: {
    podImage?: string | null;
    receivedBy?: string;
    podNote?: string;
    actorName: string;
    eventPrefix?: string;
    podTime?: string;
  },
): Promise<ShipmentDTO | null> {
  try {
    const existingRows = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    const podTimestamp = payload.podTime
      ? new Date(payload.podTime).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })
      : formatNigeriaNow();
    await db.transaction(async (tx) => {
      const nextStatus = existing.status < 6 && payload.podImage !== null ? 6 : existing.status;
      await tx
        .update(shipments)
        .set({
          ...(payload.podImage !== undefined ? { podImage: payload.podImage } : {}),
          ...(payload.receivedBy !== undefined ? { receivedBy: payload.receivedBy } : {}),
          ...(payload.podNote !== undefined ? { podNote: payload.podNote } : {}),
          ...(payload.podImage !== null ? { podTimestamp } : {}),
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, id));

      if (existing.status < 6 && payload.podImage !== null) {
        const noteSuffix = payload.receivedBy ? ` · received by ${payload.receivedBy}` : '';
        await tx.insert(shipmentEvents).values({
          shipmentId: id,
          statusLabel: FLOW[6],
          timeLabel: podTimestamp,
          locationNote: `${payload.eventPrefix ?? 'POD recorded by '}${payload.actorName}${noteSuffix}`,
        });
      }
    });

    const updatedRows = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, id))
      .limit(1);
    const events = await db
      .select()
      .from(shipmentEvents)
      .where(eq(shipmentEvents.shipmentId, id))
      .orderBy(shipmentEvents.id);

    return updatedRows[0] ? mapShipmentRow(updatedRows[0], events) : null;
  } catch (error) {
    console.error('Database update failed in updateShipmentPodRecord:', error);
    throw new Error('Failed to save proof of delivery.', { cause: error });
  }
}

export async function listAllManifests(): Promise<ManifestDTO[]> {
  try {
    const rows = await db
      .select()
      .from(manifests)
      .orderBy(desc(manifests.createdAt), desc(manifests.id));

    if (rows.length === 0) return [];

    const links = await db.select().from(manifestShipments);
    const idsByManifest = new Map<string, string[]>();
    for (const link of links) {
      const arr = idsByManifest.get(link.manifestId) ?? [];
      arr.push(link.shipmentId);
      idsByManifest.set(link.manifestId, arr);
    }

    return rows.map((r) => ({
      id: r.id,
      v: r.vehicle,
      d: r.driver,
      to: r.destState,
      ids: idsByManifest.get(r.id) ?? [],
      st: (r.status as ManifestDTO['st']) || 'Open',
      t: r.timeLabel,
    }));
  } catch (error) {
    console.error('Database query failed in listAllManifests:', error);
    throw new Error('Failed to load manifests.', { cause: error });
  }
}

export async function createManifestRecord(input: {
  vehicle: string;
  driver: string;
  destState: string;
  shipmentIds: string[];
  createdByUid: string;
}): Promise<ManifestDTO> {
  try {
    const id = `TRIP-${Date.now().toString(36).toUpperCase()}`;
    const timeLabel = formatNigeriaNow();

    await db.transaction(async (tx) => {
      await tx.insert(manifests).values({
        id,
        vehicle: input.vehicle,
        driver: input.driver,
        destState: input.destState,
        status: 'Open',
        timeLabel,
        createdByUid: input.createdByUid,
      });

      if (input.shipmentIds.length > 0) {
        await tx.insert(manifestShipments).values(
          input.shipmentIds.map((shipmentId) => ({
            manifestId: id,
            shipmentId,
          })),
        );
      }
    });

    return {
      id,
      v: input.vehicle,
      d: input.driver,
      to: input.destState,
      ids: input.shipmentIds,
      st: 'Open',
      t: timeLabel,
    };
  } catch (error) {
    console.error('Database write failed in createManifestRecord:', error);
    throw new Error('Failed to create manifest.', { cause: error });
  }
}

export async function updateManifestStatusRecord(
  id: string,
  nextStatus: 'Dispatched' | 'Arrived',
): Promise<ManifestDTO | null> {
  try {
    const existingRows = await db
      .select()
      .from(manifests)
      .where(eq(manifests.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    const links = await db
      .select()
      .from(manifestShipments)
      .where(eq(manifestShipments.manifestId, id));
    const shipmentIds = links.map((l) => l.shipmentId);

    const shipmentStatusCode = nextStatus === 'Dispatched' ? 3 : 4;
    const eventNote =
      nextStatus === 'Dispatched'
        ? `${id} · ${existing.vehicle}`
        : `${id} arrived · ${existing.destState}`;
    const timeLabel = formatNigeriaNow();

    await db.transaction(async (tx) => {
      await tx
        .update(manifests)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(manifests.id, id));

      if (shipmentIds.length > 0) {
        await tx
          .update(shipments)
          .set({ status: shipmentStatusCode, updatedAt: new Date() })
          .where(inArray(shipments.id, shipmentIds));

        await tx.insert(shipmentEvents).values(
          shipmentIds.map((sid) => ({
            shipmentId: sid,
            statusLabel: FLOW[shipmentStatusCode],
            timeLabel,
            locationNote: eventNote,
          })),
        );
      }
    });

    return {
      id: existing.id,
      v: existing.vehicle,
      d: existing.driver,
      to: existing.destState,
      ids: shipmentIds,
      st: nextStatus,
      t: existing.timeLabel,
    };
  } catch (error) {
    console.error('Database update failed in updateManifestStatusRecord:', error);
    throw new Error('Failed to update manifest status.', { cause: error });
  }
}

export async function listStaffMembers(): Promise<StaffMemberDTO[]> {
  try {
    const rows = await db
      .select()
      .from(staffMembers)
      .orderBy(staffMembers.createdAt);

    return rows.map((r) => ({
      emailKey: r.emailKey,
      email: r.email,
      name: r.name,
      role: (r.role as StaffMemberDTO['role']) || 'staff',
      active: r.active,
    }));
  } catch (error) {
    console.error('Database query failed in listStaffMembers:', error);
    throw new Error('Failed to load staff directory.', { cause: error });
  }
}

export async function upsertStaffMember(input: {
  emailKey: string;
  email: string;
  name: string;
  role: 'staff' | 'manager' | 'admin';
  createdByUid: string;
}): Promise<StaffMemberDTO> {
  try {
    const rows = await db
      .insert(staffMembers)
      .values({
        emailKey: input.emailKey,
        email: input.email,
        name: input.name,
        role: input.role,
        active: true,
        createdByUid: input.createdByUid,
      })
      .onConflictDoUpdate({
        target: staffMembers.emailKey,
        set: {
          name: input.name,
          role: input.role,
          active: true,
          updatedAt: new Date(),
        },
      })
      .returning();

    const r = rows[0];
    return {
      emailKey: r.emailKey,
      email: r.email,
      name: r.name,
      role: r.role as StaffMemberDTO['role'],
      active: r.active,
    };
  } catch (error) {
    console.error('Database write failed in upsertStaffMember:', error);
    throw new Error('Failed to save staff user.', { cause: error });
  }
}

export async function updateStaffMemberRole(
  emailKey: string,
  role: 'staff' | 'manager' | 'admin',
): Promise<StaffMemberDTO | null> {
  try {
    const rows = await db
      .update(staffMembers)
      .set({ role, updatedAt: new Date() })
      .where(eq(staffMembers.emailKey, emailKey))
      .returning();
    const r = rows[0];
    if (!r) return null;
    return {
      emailKey: r.emailKey,
      email: r.email,
      name: r.name,
      role: r.role as StaffMemberDTO['role'],
      active: r.active,
    };
  } catch (error) {
    console.error('Database update failed in updateStaffMemberRole:', error);
    throw new Error('Failed to update staff role.', { cause: error });
  }
}

export async function deleteStaffMember(emailKey: string): Promise<boolean> {
  try {
    const rows = await db
      .delete(staffMembers)
      .where(eq(staffMembers.emailKey, emailKey))
      .returning({ id: staffMembers.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Database delete failed in deleteStaffMember:', error);
    throw new Error('Failed to remove staff user.', { cause: error });
  }
}

export async function getSettingValue(key: string): Promise<string> {
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    return rows[0]?.value ?? '';
  } catch (error) {
    console.error('Database query failed in getSettingValue:', error);
    throw new Error('Failed to load settings.', { cause: error });
  }
}

export async function setSettingValue(
  key: string,
  value: string,
  updatedByUid: string,
): Promise<string> {
  try {
    await db
      .insert(appSettings)
      .values({ key, value, updatedByUid })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value, updatedByUid, updatedAt: new Date() },
      });
    return value;
  } catch (error) {
    console.error('Database write failed in setSettingValue:', error);
    throw new Error('Failed to save setting.', { cause: error });
  }
}

export async function getShipmentById(id: string): Promise<ShipmentDTO | null> {
  try {
    const rows = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const events = await db
      .select()
      .from(shipmentEvents)
      .where(eq(shipmentEvents.shipmentId, id))
      .orderBy(shipmentEvents.id);

    return mapShipmentRow(row, events);
  } catch (error) {
    console.error('Database query failed in getShipmentById:', error);
    throw new Error('Failed to load shipment.', { cause: error });
  }
}

export async function getShipmentsByIds(ids: string[]): Promise<ShipmentDTO[]> {
  if (ids.length === 0) return [];
  try {
    const rows = await db
      .select()
      .from(shipments)
      .where(inArray(shipments.id, ids));
    if (rows.length === 0) return [];

    const events = await db
      .select()
      .from(shipmentEvents)
      .where(inArray(shipmentEvents.shipmentId, ids))
      .orderBy(shipmentEvents.id);

    const eventsByShipment = new Map<string, (typeof shipmentEvents.$inferSelect)[]>();
    for (const ev of events) {
      const arr = eventsByShipment.get(ev.shipmentId) ?? [];
      arr.push(ev);
      eventsByShipment.set(ev.shipmentId, arr);
    }

    return rows.map((row) => mapShipmentRow(row, eventsByShipment.get(row.id) ?? []));
  } catch (error) {
    console.error('Database query failed in getShipmentsByIds:', error);
    throw new Error('Failed to load shipments.', { cause: error });
  }
}

export interface SmsNotificationDTO {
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

export async function createSmsNotificationLog(input: {
  shipmentId: string;
  statusCode: number;
  statusLabel: string;
  recipientName: string;
  recipientPhone: string;
  messageBody: string;
  provider: 'twilio' | 'webhook';
  deliveryStatus: string;
  externalSid?: string;
  errorDetail?: string;
}): Promise<SmsNotificationDTO> {
  try {
    const rows = await db
      .insert(smsNotifications)
      .values({
        shipmentId: input.shipmentId,
        statusCode: input.statusCode,
        statusLabel: input.statusLabel,
        recipientName: input.recipientName,
        recipientPhone: input.recipientPhone,
        messageBody: input.messageBody,
        provider: input.provider,
        deliveryStatus: input.deliveryStatus,
        externalSid: input.externalSid ?? '',
        errorDetail: input.errorDetail ?? '',
      })
      .returning();

    const r = rows[0];
    return {
      id: r.id,
      shipmentId: r.shipmentId,
      statusCode: r.statusCode,
      statusLabel: r.statusLabel,
      recipientName: r.recipientName,
      recipientPhone: r.recipientPhone,
      messageBody: r.messageBody,
      provider: r.provider === 'webhook' ? 'webhook' : 'twilio',
      deliveryStatus: r.deliveryStatus,
      externalSid: r.externalSid,
      errorDetail: r.errorDetail,
      createdAt: r.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database write failed in createSmsNotificationLog:', error);
    throw new Error('Failed to record SMS notification log.', { cause: error });
  }
}

export async function updateSmsNotificationBySid(
  externalSid: string,
  deliveryStatus: string,
  errorDetail = '',
): Promise<boolean> {
  if (!externalSid) return false;
  try {
    const rows = await db
      .update(smsNotifications)
      .set({
        deliveryStatus: deliveryStatus.slice(0, 64),
        ...(errorDetail ? { errorDetail: errorDetail.slice(0, 400) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(smsNotifications.externalSid, externalSid))
      .returning({ id: smsNotifications.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Database update failed in updateSmsNotificationBySid:', error);
    throw new Error('Failed to update SMS delivery status.', { cause: error });
  }
}

export async function listSmsNotifications(limit = 50): Promise<SmsNotificationDTO[]> {
  try {
    const rows = await db
      .select()
      .from(smsNotifications)
      .orderBy(desc(smsNotifications.createdAt), desc(smsNotifications.id))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      shipmentId: r.shipmentId,
      statusCode: r.statusCode,
      statusLabel: r.statusLabel,
      recipientName: r.recipientName,
      recipientPhone: r.recipientPhone,
      messageBody: r.messageBody,
      provider: r.provider === 'webhook' ? 'webhook' : 'twilio',
      deliveryStatus: r.deliveryStatus,
      externalSid: r.externalSid,
      errorDetail: r.errorDetail,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database query failed in listSmsNotifications:', error);
    throw new Error('Failed to load SMS notification logs.', { cause: error });
  }
}

export interface BookingRequestDTO {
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

export interface CreateBookingRequestInput {
  sender: string;
  sphone: string;
  originState: string;
  originLga: string;
  receiver: string;
  rphone: string;
  receiverEmail?: string;
  address: string;
  receiverCity?: string;
  destState: string;
  destLga?: string;
  pieces?: number;
  packaging?: string;
  item?: string;
  estimatedKg?: string;
  notes?: string;
}

export async function createBookingRequestRecord(
  input: CreateBookingRequestInput,
): Promise<BookingRequestDTO> {
  try {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const id = `REQ-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`;
    const createdLabel = formatNigeriaNow();
    const pieces = Math.max(1, Math.round(Number(input.pieces) || 1));

    const rows = await db
      .insert(bookingRequests)
      .values({
        id,
        sender: input.sender,
        sphone: input.sphone,
        originState: input.originState,
        originLga: input.originLga,
        receiver: input.receiver,
        rphone: input.rphone,
        receiverEmail: input.receiverEmail ?? '',
        address: input.address,
        receiverCity: input.receiverCity || input.destLga || '',
        destState: input.destState,
        destLga: input.destLga || '',
        pieces,
        packaging: input.packaging || 'Box',
        item: input.item || 'Parcel',
        estimatedKg: input.estimatedKg || '1',
        notes: input.notes ?? '',
        status: 'pending',
        createdLabel,
      })
      .returning();

    const r = rows[0];
    return {
      id: r.id,
      sender: r.sender,
      sphone: r.sphone,
      originState: r.originState,
      originLga: r.originLga,
      receiver: r.receiver,
      rphone: r.rphone,
      receiverEmail: r.receiverEmail,
      address: r.address,
      receiverCity: r.receiverCity,
      destState: r.destState,
      destLga: r.destLga,
      pieces: r.pieces,
      packaging: r.packaging,
      item: r.item,
      estimatedKg: r.estimatedKg,
      notes: r.notes,
      status: r.status as BookingRequestDTO['status'],
      waybillId: r.waybillId ?? undefined,
      createdLabel: r.createdLabel,
      createdAt: r.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database write failed in createBookingRequestRecord:', error);
    throw new Error('Failed to submit booking request.', { cause: error });
  }
}

export async function listBookingRequests(limit = 100): Promise<BookingRequestDTO[]> {
  try {
    const rows = await db
      .select()
      .from(bookingRequests)
      .orderBy(desc(bookingRequests.createdAt))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      sender: r.sender,
      sphone: r.sphone,
      originState: r.originState,
      originLga: r.originLga,
      receiver: r.receiver,
      rphone: r.rphone,
      receiverEmail: r.receiverEmail,
      address: r.address,
      receiverCity: r.receiverCity,
      destState: r.destState,
      destLga: r.destLga,
      pieces: r.pieces,
      packaging: r.packaging,
      item: r.item,
      estimatedKg: r.estimatedKg,
      notes: r.notes,
      status: r.status as BookingRequestDTO['status'],
      waybillId: r.waybillId ?? undefined,
      createdLabel: r.createdLabel,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database query failed in listBookingRequests:', error);
    throw new Error('Failed to load booking requests.', { cause: error });
  }
}

export async function updateBookingRequestStatus(
  id: string,
  status: 'pending' | 'billed' | 'cancelled',
  waybillId?: string,
): Promise<boolean> {
  try {
    const rows = await db
      .update(bookingRequests)
      .set({
        status,
        ...(waybillId ? { waybillId } : {}),
        updatedAt: new Date(),
      })
      .where(eq(bookingRequests.id, id))
      .returning({ id: bookingRequests.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Database update failed in updateBookingRequestStatus:', error);
    throw new Error('Failed to update booking request.', { cause: error });
  }
}
