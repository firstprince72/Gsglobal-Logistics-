import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { FLOW } from '../data/nigeriaLgas.ts';
import {
  createSmsNotificationLog,
  type ShipmentDTO,
} from '../db/repository.ts';

function getTwilioConfig() {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const fromNumber = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const messagingServiceSid = (process.env.TWILIO_MESSAGING_SERVICE_SID || '').trim();
  const configured = Boolean(accountSid && authToken && (fromNumber || messagingServiceSid));
  return { accountSid, authToken, fromNumber, messagingServiceSid, configured };
}

function getWebhookConfig() {
  const url = (process.env.STATUS_WEBHOOK_URL || '').trim();
  const secret = (process.env.STATUS_WEBHOOK_SECRET || '').trim();
  return { url, secret, configured: Boolean(url || secret) };
}

export function getNotificationProviderStatus() {
  const twilio = getTwilioConfig();
  const webhook = getWebhookConfig();
  return {
    twilioConfigured: twilio.configured,
    webhookConfigured: webhook.configured,
    twilioCallbackPath: '/api/webhooks/twilio/status',
    inboundWebhookPath: '/api/webhooks/shipment-status',
  };
}

export function normalizePhoneToE164(raw: string): { phone: string; valid: boolean } {
  const cleaned = String(raw || '').replace(/[\s\-().]/g, '');
  if (!cleaned) return { phone: '', valid: false };

  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return { phone: cleaned, valid: true };
  }
  if (/^0\d{10}$/.test(cleaned)) {
    return { phone: `+234${cleaned.slice(1)}`, valid: true };
  }
  if (/^234\d{10}$/.test(cleaned)) {
    return { phone: `+${cleaned}`, valid: true };
  }
  if (/^\d{8,15}$/.test(cleaned)) {
    return { phone: `+${cleaned}`, valid: true };
  }
  return { phone: cleaned.slice(0, 32), valid: false };
}

export function buildShipmentSmsMessage(shipment: ShipmentDTO, locationNote?: string): string {
  const statusLabel = FLOW[shipment.status] ?? FLOW[0];
  const firstName = shipment.receiver.trim().split(/\s+/)[0] || 'Customer';
  const dest = `${shipment.deliveryTown || shipment.dl}, ${shipment.ds}`;
  const notePart = locationNote ? ` Update: ${locationNote}.` : '';
  const appUrl = (process.env.APP_URL || '').trim();
  const trackPart =
    appUrl && appUrl.startsWith('https://') && !appUrl.includes('MY_APP_URL')
      ? ` Track: ${appUrl.replace(/\/$/, '')}`
      : '';

  return `Gsglobal Logistics: Hi ${firstName}, parcel ${shipment.id} (${shipment.pieces || 1} pc) is now "${statusLabel}" en route to ${dest}.${notePart}${trackPart}`;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedHost(lower.slice(7));
    }
  }

  return false;
}

export function validateExternalWebhookUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function resolveSafeWebhookUrl(rawUrl: string): Promise<URL | null> {
  const parsed = validateExternalWebhookUrl(rawUrl);
  if (!parsed) return null;
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) !== 0) {
    return parsed;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrBlockedHost(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyTwilioSignature(params: {
  signatureHeader: string;
  requestUrl: string;
  bodyParams: Record<string, string>;
}): boolean {
  const { authToken } = getTwilioConfig();
  if (!authToken || !params.signatureHeader) return false;

  const sortedKeys = Object.keys(params.bodyParams).sort();
  let data = params.requestUrl;
  for (const key of sortedKeys) {
    data += key + (params.bodyParams[key] ?? '');
  }

  const expected = crypto.createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(params.signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyGsglobalWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string,
): boolean {
  const secret = (process.env.STATUS_WEBHOOK_SECRET || '').trim();
  if (!secret || !signatureHeader) return false;

  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedHeader = `sha256=${expectedHex}`;
  const expectedBuf = Buffer.from(expectedHeader, 'utf8');
  const actualBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function dispatchShipmentStatusNotifications(
  shipment: ShipmentDTO,
  locationNote?: string,
): Promise<void> {
  const statusLabel = FLOW[shipment.status] ?? FLOW[0];
  const messageBody = buildShipmentSmsMessage(shipment, locationNote);
  const { phone, valid } = normalizePhoneToE164(shipment.rphone);

  // 1. Dispatch SMS via Twilio (or record pending_config/skipped audit trail)
  const twilio = getTwilioConfig();
  if (!valid) {
    await createSmsNotificationLog({
      shipmentId: shipment.id,
      statusCode: shipment.status,
      statusLabel,
      recipientName: shipment.receiver,
      recipientPhone: shipment.rphone || 'Missing',
      messageBody,
      provider: 'twilio',
      deliveryStatus: 'skipped',
      errorDetail: 'Invalid or missing recipient phone number.',
    });
  } else if (!twilio.configured) {
    await createSmsNotificationLog({
      shipmentId: shipment.id,
      statusCode: shipment.status,
      statusLabel,
      recipientName: shipment.receiver,
      recipientPhone: phone,
      messageBody,
      provider: 'twilio',
      deliveryStatus: 'pending_config',
      errorDetail:
        'Twilio credentials not configured on server (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).',
    });
  } else {
    try {
      const form = new URLSearchParams();
      form.set('To', phone);
      form.set('Body', messageBody);
      if (twilio.messagingServiceSid) {
        form.set('MessagingServiceSid', twilio.messagingServiceSid);
      } else {
        form.set('From', twilio.fromNumber);
      }

      const appUrl = (process.env.APP_URL || '').trim().replace(/\/$/, '');
      if (appUrl.startsWith('https://') && !appUrl.includes('MY_APP_URL')) {
        form.set('StatusCallback', `${appUrl}/api/webhooks/twilio/status`);
      }

      const authHeader = Buffer.from(`${twilio.accountSid}:${twilio.authToken}`, 'utf8').toString(
        'base64',
      );
      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
        twilio.accountSid,
      )}/Messages.json`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      });

      const json = (await res.json().catch(() => ({}))) as {
        sid?: string;
        status?: string;
        message?: string;
        code?: number;
      };

      if (!res.ok) {
        await createSmsNotificationLog({
          shipmentId: shipment.id,
          statusCode: shipment.status,
          statusLabel,
          recipientName: shipment.receiver,
          recipientPhone: phone,
          messageBody,
          provider: 'twilio',
          deliveryStatus: 'failed',
          externalSid: json.sid || '',
          errorDetail: json.message || `Twilio error (${res.status})`,
        });
      } else {
        await createSmsNotificationLog({
          shipmentId: shipment.id,
          statusCode: shipment.status,
          statusLabel,
          recipientName: shipment.receiver,
          recipientPhone: phone,
          messageBody,
          provider: 'twilio',
          deliveryStatus: json.status || 'queued',
          externalSid: json.sid || '',
        });
      }
    } catch (err: unknown) {
      await createSmsNotificationLog({
        shipmentId: shipment.id,
        statusCode: shipment.status,
        statusLabel,
        recipientName: shipment.receiver,
        recipientPhone: phone,
        messageBody,
        provider: 'twilio',
        deliveryStatus: 'failed',
        errorDetail: err instanceof Error ? err.message : 'Twilio request failed.',
      });
    }
  }

  // 2. Dispatch optional outbound signed webhook if STATUS_WEBHOOK_URL is configured
  const webhookUrlRaw = (process.env.STATUS_WEBHOOK_URL || '').trim();
  if (webhookUrlRaw) {
    const safeUrl = await resolveSafeWebhookUrl(webhookUrlRaw);
    if (!safeUrl) {
      await createSmsNotificationLog({
        shipmentId: shipment.id,
        statusCode: shipment.status,
        statusLabel,
        recipientName: shipment.receiver,
        recipientPhone: phone || shipment.rphone,
        messageBody,
        provider: 'webhook',
        deliveryStatus: 'failed',
        errorDetail: 'STATUS_WEBHOOK_URL rejected by URL safety validation.',
      });
      return;
    }

    const webhookPayload = JSON.stringify({
      event: 'shipment.status_updated',
      timestamp: new Date().toISOString(),
      shipment: {
        id: shipment.id,
        status: shipment.status,
        statusLabel,
        receiver: shipment.receiver,
        recipientPhone: phone || shipment.rphone,
        origin: `${shipment.ol}, ${shipment.os}`,
        destination: `${shipment.deliveryTown || shipment.dl}, ${shipment.ds}`,
        pieces: shipment.pieces,
        locationNote: locationNote || '',
      },
      smsBody: messageBody,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Gsglobal-Logistics-Webhook/1.0',
    };
    const secret = (process.env.STATUS_WEBHOOK_SECRET || '').trim();
    if (secret) {
      const sig = crypto.createHmac('sha256', secret).update(webhookPayload).digest('hex');
      headers['X-Gsglobal-Signature'] = `sha256=${sig}`;
    }

    try {
      const whRes = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers,
        body: webhookPayload,
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      });
      await createSmsNotificationLog({
        shipmentId: shipment.id,
        statusCode: shipment.status,
        statusLabel,
        recipientName: shipment.receiver,
        recipientPhone: phone || shipment.rphone,
        messageBody,
        provider: 'webhook',
        deliveryStatus: whRes.ok ? 'delivered' : 'failed',
        errorDetail: whRes.ok ? '' : `Webhook responded with HTTP ${whRes.status}`,
      });
    } catch (err: unknown) {
      await createSmsNotificationLog({
        shipmentId: shipment.id,
        statusCode: shipment.status,
        statusLabel,
        recipientName: shipment.receiver,
        recipientPhone: phone || shipment.rphone,
        messageBody,
        provider: 'webhook',
        deliveryStatus: 'failed',
        errorDetail: err instanceof Error ? err.message : 'Outbound webhook failed.',
      });
    }
  }
}
