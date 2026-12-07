import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBookingRequestRecord,
  createManifestRecord,
  createShipmentRecord,
  deleteStaffMember,
  getPublicTrackingById,
  getSettingValue,
  getShipmentById,
  getShipmentsByIds,
  listAllManifests,
  listAllShipments,
  listBookingRequests,
  listSmsNotifications,
  listStaffMembers,
  setSettingValue,
  updateBookingRequestStatus,
  updateManifestStatusRecord,
  updateShipmentPodRecord,
  updateShipmentStatusRecord,
  updateSmsNotificationBySid,
  updateStaffMemberRole,
  upsertStaffMember,
} from './src/db/repository.ts';
import {
  normalizeEmailKey,
  requireStaffRole,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { getNigerianRouteIntel } from './src/lib/gemini.ts';
import {
  dispatchShipmentStatusNotifications,
  getNotificationProviderStatus,
  verifyGsglobalWebhookSignature,
  verifyTwilioSignature,
} from './src/lib/notifications.ts';
import { STATE_NAMES } from './src/data/nigeriaLgas.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type RawBodyRequest = express.Request & { rawBody?: Buffer };

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', true);
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf;
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/settings/logo', async (_req, res) => {
    try {
      const data = await getSettingValue('logo');
      res.json({ data });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load logo.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/tracking/:id', async (req, res) => {
    const id = String(req.params.id || '').trim().toUpperCase();
    if (!/^E[0-9]{11}$/.test(id)) {
      return res.status(404).json({ error: `No shipment found for ${id}.` });
    }
    try {
      const tracking = await getPublicTrackingById(id);
      if (!tracking) {
        return res.status(404).json({ error: `No shipment found for ${id}.` });
      }
      res.json(tracking);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to track shipment.';
      res.status(500).json({ error: msg });
    }
  });

  function parseShipmentBody(raw: unknown, src: 'online' | 'staff') {
    const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const accountType: 'Walk-in' | 'Corporates' =
      b.accountType === 'Corporates' ? 'Corporates' : 'Walk-in';
    const accountNumber = String(b.accountNumber || '').trim().slice(0, 64);
    const sender = String(b.sender || '').trim().slice(0, 120);
    const sphone = String(b.sphone || '').trim().slice(0, 32);
    const receiver = String(b.receiver || '').trim().slice(0, 120);
    const rphone = String(b.rphone || '').trim().slice(0, 32);
    const receiverEmail = String(b.receiverEmail || '').trim().slice(0, 160);
    const os = String(b.os || '').trim().slice(0, 60);
    const ol = String(b.ol || '').trim().slice(0, 80);
    const ds = String(b.ds || '').trim().slice(0, 60);
    const dl = String(b.dl || '').trim().slice(0, 80);
    const addr = String(b.addr || '').trim().slice(0, 240);
    const receiverCity = String(b.receiverCity || dl).trim().slice(0, 80);
    const receiverCountry = String(b.receiverCountry || 'Nigeria').trim().slice(0, 80) || 'Nigeria';
    const deliveryCity = String(b.deliveryCity || ds).trim().slice(0, 80);
    const deliveryTown = String(b.deliveryTown || dl).trim().slice(0, 80);
    const flyerNo = String(b.flyerNo || '').trim().slice(0, 64);
    const packaging = String(b.packaging || 'Box').trim().slice(0, 64);
    const deliveryType = String(b.deliveryType || 'Standard').trim().slice(0, 64);
    const boxCrating = String(b.boxCrating || 'None').trim().slice(0, 64);
    const piecesNum = Number(b.pieces);
    const pieces = Number.isFinite(piecesNum) && piecesNum >= 1 ? Math.min(10000, Math.round(piecesNum)) : 0;
    const item = String(b.item || 'Parcel').trim().slice(0, 200);
    const kgNum = Number(b.kg);
    const kg = Number.isFinite(kgNum) && kgNum > 0 ? String(kgNum).slice(0, 16) : '';
    const allowAckCopy = Boolean(b.allowAckCopy);
    const svc: 'Standard' | 'Express' =
      b.svc === 'Express' || deliveryType.toLowerCase().includes('express') || deliveryType.toLowerCase().includes('same-day') || deliveryType.toLowerCase().includes('priority')
        ? 'Express'
        : 'Standard';
    const paymentMethod = String(b.paymentMethod || '').trim().slice(0, 64);

    const numOrUndefined = (val: unknown) => {
      if (val === '' || val === null || val === undefined) return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
    };

    if (
      !sender ||
      !sphone ||
      !receiver ||
      !rphone ||
      !addr ||
      !receiverCity ||
      !ds ||
      !deliveryCity ||
      !deliveryTown ||
      !packaging ||
      !deliveryType ||
      !boxCrating ||
      pieces < 1 ||
      !kg ||
      !paymentMethod
    ) {
      return {
        error:
          'Complete all required fields (*): sender, recipient, delivery address/city/town/state, packaging, delivery type, box/crating, pieces, weight, and payment method.',
      };
    }

    if (accountType === 'Corporates' && !accountNumber) {
      return { error: 'Enter the corporate account number for Corporates account type.' };
    }

    return {
      data: {
        accountType,
        accountNumber,
        sender,
        sphone,
        receiver,
        rphone,
        receiverEmail,
        os,
        ol,
        ds,
        dl,
        addr,
        receiverCity,
        receiverCountry,
        deliveryCity,
        deliveryTown,
        flyerNo,
        packaging,
        deliveryType,
        boxCrating,
        pieces,
        item,
        kg,
        allowAckCopy,
        svc,
        declaredValue: numOrUndefined(b.declaredValue) ?? 0,
        onforwardingCharge: numOrUndefined(b.onforwardingCharge),
        insuranceCharge: numOrUndefined(b.insuranceCharge),
        cratingCharge: numOrUndefined(b.cratingCharge),
        fuelSurcharge: numOrUndefined(b.fuelSurcharge),
        demandSurcharge: numOrUndefined(b.demandSurcharge),
        otherSurcharge: numOrUndefined(b.otherSurcharge),
        serviceCharge: numOrUndefined(b.serviceCharge),
        discount: numOrUndefined(b.discount),
        paymentMethod,
        vat: numOrUndefined(b.vat),
        src,
      },
    };
  }

  app.post('/api/intel/route', async (req, res) => {
    try {
      const originState = String(req.body?.originState || '').trim();
      const destState = String(req.body?.destState || '').trim();
      const queryContext = String(req.body?.query || '').trim();

      if (!STATE_NAMES.includes(originState) || !STATE_NAMES.includes(destState)) {
        return res.status(400).json({ error: 'Select valid Nigerian origin and destination states.' });
      }

      const intel = await getNigerianRouteIntel(originState, destState, queryContext);
      res.json(intel);
    } catch (error: unknown) {
      console.error('Route intel error:', error);
      const msg = error instanceof Error ? error.message : 'Unable to fetch Google Search route data.';
      res.status(500).json({ error: msg });
    }
  });

  app.get(
    '/api/staff/me',
    requireStaffRole(['staff', 'manager', 'admin']),
    (req: AuthRequest, res) => {
      res.json(req.staffProfile);
    },
  );

  app.get(
    '/api/shipments',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (_req, res) => {
      try {
        const list = await listAllShipments();
        res.json(list);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to load shipments.';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Public booking requests: visitor submits pickup & recipient details; Admin reviews, bills, and generates waybill
  app.post('/api/booking-requests', async (req, res) => {
    try {
      const b = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const sender = String(b.sender || '').trim().slice(0, 120);
      const sphone = String(b.sphone || '').trim().slice(0, 32);
      const originState = String(b.originState || '').trim().slice(0, 60);
      const originLga = String(b.originLga || '').trim().slice(0, 80);
      const receiver = String(b.receiver || '').trim().slice(0, 120);
      const rphone = String(b.rphone || '').trim().slice(0, 32);
      const receiverEmail = String(b.receiverEmail || '').trim().slice(0, 160);
      const address = String(b.address || '').trim().slice(0, 240);
      const receiverCity = String(b.receiverCity || '').trim().slice(0, 80);
      const destState = String(b.destState || '').trim().slice(0, 60);
      const destLga = String(b.destLga || '').trim().slice(0, 80);
      const piecesNum = Number(b.pieces);
      const pieces = Number.isFinite(piecesNum) && piecesNum >= 1 ? Math.min(10000, Math.round(piecesNum)) : 1;
      const packaging = String(b.packaging || 'Box').trim().slice(0, 64);
      const item = String(b.item || 'Parcel').trim().slice(0, 200);
      const estimatedKg = String(b.estimatedKg || '1').trim().slice(0, 16);
      const notes = String(b.notes || '').trim().slice(0, 400);

      if (!sender || !sphone) {
        return res.status(400).json({ error: 'Please enter your full name or company and phone number.' });
      }
      if (!receiver || !rphone || !address || !destState) {
        return res.status(400).json({ error: 'Please complete all recipient information (name, phone, delivery address, destination state).' });
      }

      const request = await createBookingRequestRecord({
        sender,
        sphone,
        originState: originState || 'Rivers',
        originLga: originLga || 'Port Harcourt',
        receiver,
        rphone,
        receiverEmail,
        address,
        receiverCity: receiverCity || destLga || destState,
        destState,
        destLga,
        pieces,
        packaging,
        item,
        estimatedKg,
        notes,
      });

      res.status(201).json(request);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to submit booking request.';
      res.status(500).json({ error: msg });
    }
  });

  app.get(
    '/api/booking-requests',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (_req, res) => {
      try {
        const list = await listBookingRequests(100);
        res.json(list);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to load booking requests.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.patch(
    '/api/booking-requests/:id/status',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (req, res) => {
      const id = String(req.params.id || '').trim().toUpperCase();
      const status =
        req.body?.status === 'cancelled'
          ? 'cancelled'
          : req.body?.status === 'pending'
            ? 'pending'
            : null;
      if (!status) {
        return res.status(400).json({ error: 'Invalid status.' });
      }
      try {
        const ok = await updateBookingRequestStatus(id, status);
        if (!ok) {
          return res.status(404).json({ error: 'Booking request not found.' });
        }
        res.json({ ok: true });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to update request.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.post(
    '/api/staff/shipments',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (req, res) => {
      try {
        const parsed = parseShipmentBody(req.body, 'staff');
        if ('error' in parsed) {
          return res.status(400).json({ error: parsed.error });
        }
        const shipment = await createShipmentRecord(parsed.data);
        const bookingReqId = String(req.body?.bookingRequestId || '').trim().toUpperCase();
        if (bookingReqId) {
          await updateBookingRequestStatus(bookingReqId, 'billed', shipment.id).catch(() => {});
        }
        res.status(201).json(shipment);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to generate waybill.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.patch(
    '/api/shipments/:id/status',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (req: AuthRequest, res) => {
      const id = String(req.params.id || '').trim().toUpperCase();
      const status = Number(req.body?.status);
      if (!Number.isInteger(status) || status < 0 || status > 6) {
        return res.status(400).json({ error: 'Invalid status code.' });
      }
      try {
        const before = await getShipmentById(id);
        if (!before) {
          return res.status(404).json({ error: `No shipment ${id}` });
        }
        const locationNote = String(req.body?.location || req.staffProfile?.name || 'Staff').slice(
          0,
          160,
        );
        const updated = await updateShipmentStatusRecord(id, status, locationNote);
        if (!updated) {
          return res.status(404).json({ error: `No shipment ${id}` });
        }
        if (before.status !== updated.status) {
          void dispatchShipmentStatusNotifications(updated, locationNote).catch((err) => {
            console.error('Notification dispatch error:', err);
          });
        }
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to update status.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.patch(
    '/api/shipments/:id/pod',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (req: AuthRequest, res) => {
      const id = String(req.params.id || '').trim().toUpperCase();
      try {
        const before = await getShipmentById(id);
        if (!before) {
          return res.status(404).json({ error: `No shipment ${id}` });
        }
        const podImage = req.body?.podImage === null ? null : typeof req.body?.podImage === 'string' ? req.body.podImage : undefined;
        if (podImage && podImage.length > 900000) {
          return res.status(400).json({ error: 'POD image is too large.' });
        }
        const updated = await updateShipmentPodRecord(id, {
          podImage,
          receivedBy: typeof req.body?.receivedBy === 'string' ? req.body.receivedBy.trim().slice(0, 120) : undefined,
          podNote: typeof req.body?.podNote === 'string' ? req.body.podNote.trim().slice(0, 400) : undefined,
          actorName: req.staffProfile?.name || 'Staff',
          eventPrefix: typeof req.body?.eventPrefix === 'string' ? req.body.eventPrefix.slice(0, 60) : undefined,
          podTime: typeof req.body?.podTime === 'string' ? req.body.podTime : undefined,
        });
        if (!updated) {
          return res.status(404).json({ error: `No shipment ${id}` });
        }
        if (before.status !== updated.status) {
          const note = updated.rby ? `Received by ${updated.rby}` : 'Proof of delivery recorded';
          void dispatchShipmentStatusNotifications(updated, note).catch((err) => {
            console.error('POD notification dispatch error:', err);
          });
        }
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to save POD.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.get(
    '/api/manifests',
    requireStaffRole(['manager', 'admin']),
    async (_req, res) => {
      try {
        const list = await listAllManifests();
        res.json(list);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to load manifests.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.post(
    '/api/manifests',
    requireStaffRole(['manager', 'admin']),
    async (req: AuthRequest, res) => {
      try {
        const vehicle = String(req.body?.v || '').trim();
        const driver = String(req.body?.d || '').trim();
        const destState = String(req.body?.to || '').trim();
        const ids = Array.isArray(req.body?.ids)
          ? req.body.ids.map((x: unknown) => String(x).trim().toUpperCase()).filter(Boolean)
          : [];

        if (!vehicle || !driver) {
          return res.status(400).json({ error: 'Enter the vehicle number and driver name first.' });
        }
        if (ids.length === 0) {
          return res.status(400).json({ error: 'Tick at least one shipment before adding the manifest.' });
        }

        const manifest = await createManifestRecord({
          vehicle: vehicle.slice(0, 64),
          driver: driver.slice(0, 120),
          destState: destState.slice(0, 60),
          shipmentIds: ids.slice(0, 200),
          createdByUid: req.staffProfile!.uid,
        });
        res.status(201).json(manifest);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to create manifest.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.patch(
    '/api/manifests/:id/status',
    requireStaffRole(['manager', 'admin']),
    async (req, res) => {
      const id = String(req.params.id || '').trim().toUpperCase();
      const nextStatus = req.body?.st === 'Arrived' ? 'Arrived' : req.body?.st === 'Dispatched' ? 'Dispatched' : null;
      if (!nextStatus) {
        return res.status(400).json({ error: 'Invalid manifest status.' });
      }
      try {
        const targetCode = nextStatus === 'Dispatched' ? 3 : 4;
        const beforeManifests = await listAllManifests();
        const existingManifest = beforeManifests.find((m) => m.id === id);
        if (!existingManifest) {
          return res.status(404).json({ error: 'Manifest not found.' });
        }
        const beforeShipments = await getShipmentsByIds(existingManifest.ids);
        const changedIds = new Set(
          beforeShipments.filter((s) => s.status !== targetCode).map((s) => s.id),
        );

        const updated = await updateManifestStatusRecord(id, nextStatus);
        if (!updated) {
          return res.status(404).json({ error: 'Manifest not found.' });
        }
        if (changedIds.size > 0) {
          const affected = (await getShipmentsByIds(updated.ids)).filter((s) =>
            changedIds.has(s.id),
          );
          const note =
            nextStatus === 'Dispatched'
              ? `${updated.id} · ${updated.v}`
              : `${updated.id} arrived · ${updated.to}`;
          void Promise.allSettled(
            affected.map((shipment) => dispatchShipmentStatusNotifications(shipment, note)),
          ).catch((err) => {
            console.error('Manifest SMS notification dispatch error:', err);
          });
        }
        res.json(updated);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to update manifest.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.get('/api/users', requireStaffRole(['admin']), async (_req, res) => {
    try {
      const list = await listStaffMembers();
      res.json(list);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load team directory.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/users', requireStaffRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const role = req.body?.role;
      if (!name || !email || !email.includes('@')) {
        return res.status(400).json({ error: 'Enter a valid full name and Google email address.' });
      }
      if (!['staff', 'manager', 'admin'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role selected.' });
      }
      const member = await upsertStaffMember({
        emailKey: normalizeEmailKey(email),
        email: email.slice(0, 160),
        name: name.slice(0, 120),
        role,
        createdByUid: req.staffProfile!.uid,
      });
      res.status(201).json(member);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to add staff user.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/users/:emailKey', requireStaffRole(['admin']), async (req, res) => {
    const emailKey = String(req.params.emailKey || '').trim();
    const role = req.body?.role;
    if (!['staff', 'manager', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }
    try {
      const updated = await updateStaffMemberRole(emailKey, role);
      if (!updated) {
        return res.status(404).json({ error: 'Staff member not found.' });
      }
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update role.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/users/:emailKey', requireStaffRole(['admin']), async (req, res) => {
    const emailKey = String(req.params.emailKey || '').trim();
    try {
      await deleteStaffMember(emailKey);
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to remove staff user.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/settings/logo', requireStaffRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const data = String(req.body?.data ?? '');
      if (data.length > 800000) {
        return res.status(400).json({ error: 'Logo file is too large.' });
      }
      const saved = await setSettingValue('logo', data, req.staffProfile!.uid);
      res.json({ data: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save logo.';
      res.status(500).json({ error: msg });
    }
  });

  app.get(
    '/api/notifications',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (_req, res) => {
      try {
        const logs = await listSmsNotifications(50);
        res.json({
          ...getNotificationProviderStatus(),
          logs,
        });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to load SMS notification logs.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.post(
    '/api/notifications/resend',
    requireStaffRole(['staff', 'manager', 'admin']),
    async (req: AuthRequest, res) => {
      const shipmentId = String(req.body?.shipmentId || '').trim().toUpperCase();
      if (!/^E[0-9]{11}$/.test(shipmentId)) {
        return res.status(400).json({ error: 'Enter a valid 12-character waybill number.' });
      }
      try {
        const shipment = await getShipmentById(shipmentId);
        if (!shipment) {
          return res.status(404).json({ error: `No shipment found for ${shipmentId}.` });
        }
        await dispatchShipmentStatusNotifications(
          shipment,
          `Triggered by ${req.staffProfile?.name || 'Staff'}`,
        );
        const logs = await listSmsNotifications(50);
        res.json({ ok: true, logs });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to trigger SMS notification.';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Twilio Delivery Status Callback Webhook
  app.post(
    '/api/webhooks/twilio/status',
    express.urlencoded({ extended: false, limit: '64kb' }),
    async (req, res) => {
      if (!(process.env.TWILIO_AUTH_TOKEN || '').trim()) {
        return res.status(503).json({ error: 'Twilio webhook verification secret not configured.' });
      }
      const sig = String(req.headers['x-twilio-signature'] || '');
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const host = req.get('x-forwarded-host') || req.get('host') || '';
      const requestUrl =
        (process.env.APP_URL || '').trim().startsWith('https://') &&
        !(process.env.APP_URL || '').includes('MY_APP_URL')
          ? `${process.env.APP_URL!.trim().replace(/\/$/, '')}${req.originalUrl}`
          : `${proto}://${host}${req.originalUrl}`;

      const bodyParams: Record<string, string> = {};
      if (req.body && typeof req.body === 'object') {
        for (const [k, v] of Object.entries(req.body as Record<string, unknown>)) {
          bodyParams[k] = String(v ?? '');
        }
      }

      if (!verifyTwilioSignature({ signatureHeader: sig, requestUrl, bodyParams })) {
        return res.status(401).json({ error: 'Invalid Twilio signature.' });
      }

      const sid = String(bodyParams.MessageSid || bodyParams.SmsSid || '').trim();
      const status = String(bodyParams.MessageStatus || bodyParams.SmsStatus || '').trim();
      const errCode = String(bodyParams.ErrorCode || '').trim();
      const errMsg = String(bodyParams.ErrorMessage || '').trim();
      const detail = errCode || errMsg ? [errCode, errMsg].filter(Boolean).join(': ') : '';

      try {
        if (sid && status) {
          await updateSmsNotificationBySid(sid, status, detail);
        }
        res.status(200).type('text/plain').send('OK');
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to record Twilio status callback.';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Signed Inbound Shipment Status Webhook (triggers automated SMS to recipient)
  app.post('/api/webhooks/shipment-status', async (req: RawBodyRequest, res) => {
    if (!(process.env.STATUS_WEBHOOK_SECRET || '').trim()) {
      return res.status(503).json({ error: 'Webhook secret not configured on server.' });
    }
    const sig = String(req.headers['x-gsglobal-signature'] || '');
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    if (!verifyGsglobalWebhookSignature(rawBody, sig)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const shipmentId = String(req.body?.shipmentId || '').trim().toUpperCase();
    const status = Number(req.body?.status);
    const locationNote = String(req.body?.location || 'External Webhook').trim().slice(0, 160);

    if (!/^E[0-9]{11}$/.test(shipmentId)) {
      return res.status(400).json({ error: 'Invalid shipmentId.' });
    }
    if (!Number.isInteger(status) || status < 0 || status > 6) {
      return res.status(400).json({ error: 'Invalid status code (0-6).' });
    }

    try {
      const before = await getShipmentById(shipmentId);
      if (!before) {
        return res.status(404).json({ error: `No shipment ${shipmentId}` });
      }
      const updated = await updateShipmentStatusRecord(shipmentId, status, locationNote);
      if (!updated) {
        return res.status(404).json({ error: `No shipment ${shipmentId}` });
      }
      if (before.status !== updated.status) {
        void dispatchShipmentStatusNotifications(updated, locationNote).catch((err) => {
          console.error('Webhook notification dispatch error:', err);
        });
      }
      res.json({ ok: true, shipment: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to process status webhook.';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Gsglobal Logistics server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
