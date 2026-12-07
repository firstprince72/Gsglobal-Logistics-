import React from 'react';
import { Download, Printer, X } from 'lucide-react';
import { FLOW } from '../data/nigeriaLgas';
import { buildCode39Bars, buildCode39SvgString } from '../lib/barcode';
import type { Shipment } from '../types/logistics';
import { BrandLogo } from './BrandLogo';
import { BankPaymentDetails } from './BankPaymentDetails';

interface WaybillModalProps {
  shipment: Shipment;
  logoData: string;
  onClose: () => void;
}

function fmtNaira(value: number | undefined): string {
  return `₦${Number(value || 0).toLocaleString('en-NG')}`;
}

export const WaybillModal: React.FC<WaybillModalProps> = ({
  shipment,
  logoData,
  onClose,
}) => {
  const ackWaybillId = React.useMemo(() => {
    const trimmed = shipment.id.trim();
    const lastChar = trimmed.slice(-1);
    const prefix = trimmed.slice(0, -1);
    const parsed = parseInt(lastChar, 10);
    if (!isNaN(parsed)) {
      const nextDigit = (parsed + 1) % 10;
      return `${prefix}${nextDigit}R`;
    }
    return `${trimmed}R`;
  }, [shipment.id]);

  const { totalWidth, bars } = buildCode39Bars(shipment.id);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadHtml = () => {
    const logoHtml = logoData
      ? `<img src="${logoData}" alt="Gsglobal Logistics" style="height:54px;width:auto;display:block">`
      : `<div style="font:700 26px Arial,sans-serif;color:#12263f">Gsglobal <span style="color:#c9541d;font-size:13px;letter-spacing:4px;display:block">LOGISTICS</span></div>`;

    const ackTag = shipment.allowAckCopy
      ? `<div style="display:inline-block;border:1px solid #000;padding:2px 6px;font-size:11px;font-weight:700;margin-top:4px">ACKNOWLEDGE COPY</div>`
      : '';

    const bankDetailsHtml =
      shipment.paymentMethod === 'Bank Transfer'
        ? `<div style="border:1px solid #000;padding:8px;margin:10px 0;font-size:11px;background:#fafafa">
<b>OFFICIAL BANK TRANSFER DETAILS (Beneficiary: Goodluck Joseph C.)</b><br>
1. Sterling Bank &nbsp;&middot;&nbsp; Account No: <b>0091499005</b><br>
2. Moniepoint &nbsp;&middot;&nbsp; Account No: <b>8132217107</b>
</div>`
        : '';

    const ackSectionHtml = shipment.allowAckCopy
      ? `<div style="page-break-before:always;margin-top:24px;border-top:2px dashed #000;padding-top:20px">
<div class="top"><div>${logoHtml}</div><div class="ttl">ACKNOWLEDGEMENT COPY<div style="font:12px Arial">${shipment.created}</div><div style="display:inline-block;border:1px solid #000;padding:2px 6px;font-size:11px;font-weight:700;margin-top:4px">ACK COPY: ${ackWaybillId}</div></div></div>
<div class="bcw">${buildCode39SvgString(ackWaybillId)}<div class="no">${ackWaybillId}</div></div>
<div class="g">
<div><b>Master Waybill Ref</b>${shipment.id}</div>
<div><b>Return Recipient (Sender)</b>${shipment.sender}<br>${shipment.sphone}<br>Origin: ${shipment.ol}, ${shipment.os}</div>
<div><b>Consignment</b>${shipment.pieces || 1} pc(s) · ${shipment.kg} kg · ${shipment.packaging || 'Box'}</div>
<div><b>Item Description</b>${shipment.item || 'Parcel'}</div>
</div>
<div class="sig"><div>Sender signature</div><div>Courier</div><div>Receiver signature and date</div><div>Acknowledgement copy receipt</div></div>
</div>`
      : '';

    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Waybill ${shipment.id}</title>
<style>
body{margin:16px;font:13px/1.4 Arial,sans-serif;color:#000}
.sheet{background:#fff;border:2px solid #000;padding:16px;max-width:780px;margin:0 auto}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:10px}
.ttl{text-align:right;font:700 24px Arial,sans-serif}
.bcw{text-align:center;padding:10px 0;border-bottom:1px solid #000}
.bcw svg{width:min(100%,380px);height:58px;display:block;margin:0 auto}
.no{font:700 22px 'Courier New',monospace;letter-spacing:3px;margin-top:4px}
.g{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid #000}
.g>div{padding:7px 8px;border-right:1px solid #000;border-bottom:1px solid #ccc}
.g>div:nth-child(2n){border-right:0}
.pay{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid #000}
.pay>div{padding:6px 8px;border-right:1px solid #ccc;border-bottom:1px solid #ccc}
.pay>div:nth-child(4n){border-right:0}
b{display:block;font-size:10px;text-transform:uppercase;color:#444}
.sig{display:flex;gap:16px;margin-top:24px}
.sig div{flex:1;border-top:1px solid #000;padding-top:3px;font-size:11px}
</style></head><body>
<div class="sheet">
<div class="top"><div>${logoHtml}</div><div class="ttl">WAYBILL<div style="font:12px Arial">${shipment.created}</div>${ackTag}</div></div>
<div class="bcw">${buildCode39SvgString(shipment.id)}<div class="no">${shipment.id}</div></div>
<div class="g">
<div><b>Sender (${shipment.accountType}${shipment.accountNumber ? ' · #' + shipment.accountNumber : ''})</b>${shipment.sender}<br>${shipment.sphone}<br>Origin: ${shipment.ol}, ${shipment.os}</div>
<div><b>Recipient</b>${shipment.receiver}<br>${shipment.rphone}${shipment.receiverEmail ? '<br>' + shipment.receiverEmail : ''}</div>
<div><b>Delivery Address</b>${shipment.addr}<br>${shipment.receiverCity || shipment.dl}, ${shipment.ds}, ${shipment.receiverCountry || 'Nigeria'}</div>
<div><b>Delivery Hub / Town</b>Delivery City: ${shipment.deliveryCity || shipment.ds}<br>Delivery Town: ${shipment.deliveryTown || shipment.dl}</div>
<div><b>Shipment Specs</b>Pieces: <strong>${shipment.pieces || 1}</strong> · Weight: <strong>${shipment.kg} kg</strong><br>Packaging: ${shipment.packaging || 'Box'} · Box/Crating: ${shipment.boxCrating || 'None'}</div>
<div><b>Delivery &amp; Flyer</b>Delivery Type: ${shipment.deliveryType || shipment.svc}${shipment.flyerNo ? '<br>Flyer No: ' + shipment.flyerNo : ''}<br>Acknowledge Copy: ${shipment.allowAckCopy ? 'Yes' : 'No'}</div>
<div><b>Content Description</b>${shipment.item || 'Parcel'}</div>
<div><b>Status</b>${FLOW[shipment.status] ?? FLOW[0]}</div>
</div>
<div class="pay">
<div><b>Declared Value</b>${fmtNaira(shipment.declaredValue)}</div>
<div><b>Service Charge</b>${fmtNaira(shipment.serviceCharge)}</div>
<div><b>Onforwarding</b>${fmtNaira(shipment.onforwardingCharge)}</div>
<div><b>Insurance</b>${fmtNaira(shipment.insuranceCharge)}</div>
<div><b>Crating Charge</b>${fmtNaira(shipment.cratingCharge)}</div>
<div><b>Fuel Surcharge</b>${fmtNaira(shipment.fuelSurcharge)}</div>
<div><b>Demand Surcharge</b>${fmtNaira(shipment.demandSurcharge)}</div>
<div><b>Other Surcharge</b>${fmtNaira(shipment.otherSurcharge)}</div>
<div><b>Discount</b>${fmtNaira(shipment.discount)}</div>
<div><b>VAT</b>${fmtNaira(shipment.vat)}</div>
<div><b>Payment Method</b>${shipment.paymentMethod || 'Cash'}</div>
<div style="background:#f5f5f5"><b>Total Amount</b><strong>${fmtNaira(shipment.fee)}</strong></div>
</div>
${bankDetailsHtml}
<div class="sig"><div>Sender signature</div><div>Courier</div><div>Receiver signature and date</div>${shipment.allowAckCopy ? '<div>Acknowledge copy receipt</div>' : ''}</div>
<p style="font-size:11px;margin:10px 0 0">Gsglobal Logistics · 40 Ken Saro Wiwa Stadium Road, Port Harcourt · +234 906 766 2981 · info.gjoseph@gmail.com</p>
${ackSectionHtml}
</div></body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shipment.id}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasPod = !!(shipment.pod || shipment.rby || shipment.podn);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13233a] p-4 sm:p-5 text-[#12263f] dark:text-slate-100 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download waybill
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close waybill"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4 mr-1" aria-hidden="true" />
              Close
            </button>
          </div>

          {hasPod && (
            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700">
              <p className="text-sm">
                <strong>Proof of delivery recorded</strong>
                {shipment.rby ? ` · received by ${shipment.rby}` : ''}
                {shipment.podt ? ` (${shipment.podt})` : ''}
              </p>
              {shipment.podn && (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{shipment.podn}</p>
              )}
              {shipment.pod && (
                <img
                  src={shipment.pod}
                  alt="Proof of delivery"
                  referrerPolicy="no-referrer"
                  className="mt-2 max-h-64 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                />
              )}
            </div>
          )}
        </div>

        {/* Paper-white printable waybill sheet */}
        <div
          id="waybill-print-area"
          className="bg-white text-black border-2 border-black p-4 sm:p-5 text-sm leading-snug"
        >
          <div className="flex items-start justify-between gap-4 border-b-2 border-black pb-2.5">
            <div className="h-14">
              <BrandLogo logoData={logoData} className="h-14 w-auto" forcePaper />
            </div>
            <div className="text-right font-display text-2xl font-bold leading-none">
              WAYBILL
              <div className="mt-1 font-sans text-xs font-normal">{shipment.created}</div>
            </div>
          </div>

          <div className="py-3 text-center border-b border-black">
            <svg
              viewBox={`0 0 ${totalWidth} 60`}
              preserveAspectRatio="none"
              role="img"
              aria-label={`Barcode ${shipment.id}`}
              className="mx-auto block h-16 w-full max-w-[380px]"
            >
              {bars.map((b, idx) => (
                <rect key={idx} x={b.x} width={b.width} height={60} fill="#000" />
              ))}
            </svg>
            <div className="mt-1.5 font-mono-tabular text-2xl font-bold tracking-[0.2em]">
              {shipment.id}
            </div>
          </div>

          {/* Sender & Recipient + Shipment Information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-black">
            <div className="p-2.5 border-b sm:border-r border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Sender ({shipment.accountType}
                {shipment.accountNumber ? ` · #${shipment.accountNumber}` : ''})
              </span>
              <div className="font-semibold">{shipment.sender}</div>
              <div>{shipment.sphone}</div>
              <div className="text-xs text-neutral-700">
                Origin: {shipment.ol}, {shipment.os}
              </div>
            </div>
            <div className="p-2.5 border-b border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Recipient
              </span>
              <div className="font-semibold">{shipment.receiver}</div>
              <div>{shipment.rphone}</div>
              {shipment.receiverEmail && (
                <div className="text-xs text-neutral-700">{shipment.receiverEmail}</div>
              )}
            </div>

            <div className="p-2.5 border-b sm:border-r border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Delivery Address
              </span>
              <div>{shipment.addr}</div>
              <div className="text-xs text-neutral-700">
                {shipment.receiverCity || shipment.dl}, {shipment.ds}, {shipment.receiverCountry || 'Nigeria'}
              </div>
            </div>
            <div className="p-2.5 border-b border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Delivery City / Town
              </span>
              <div>City: {shipment.deliveryCity || shipment.ds}</div>
              <div>Town (LGA): {shipment.deliveryTown || shipment.dl}</div>
            </div>

            <div className="p-2.5 border-b sm:border-r border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Pieces / Weight / Packaging
              </span>
              <div className="tabular-nums">
                <strong className="font-bold">{shipment.pieces || 1} pc(s)</strong> ·{' '}
                <strong className="font-bold">{shipment.kg} kg</strong>
              </div>
              <div className="text-xs text-neutral-700">
                Packaging: {shipment.packaging || 'Box'} · Box/Crating: {shipment.boxCrating || 'None'}
              </div>
            </div>
            <div className="p-2.5 border-b border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Delivery Type / Flyer / Ack Copy
              </span>
              <div>{shipment.deliveryType || shipment.svc}</div>
              <div className="text-xs text-neutral-700">
                {shipment.flyerNo ? `Flyer No: ${shipment.flyerNo} · ` : ''}
                Acknowledge Copy: {shipment.allowAckCopy ? 'Yes' : 'No'}
              </div>
            </div>

            <div className="p-2.5 sm:border-r border-black/30">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Content Description
              </span>
              <div>{shipment.item || 'Parcel'}</div>
            </div>
            <div className="p-2.5">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">
                Current Status
              </span>
              <div className="font-semibold">{FLOW[shipment.status] ?? FLOW[0]}</div>
            </div>
          </div>

          {/* Payment Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-black text-xs">
            <div className="p-2 border-b border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Declared Value</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.declaredValue)}</span>
            </div>
            <div className="p-2 border-b sm:border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Service Charge</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.serviceCharge)}</span>
            </div>
            <div className="p-2 border-b border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Onforwarding</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.onforwardingCharge)}</span>
            </div>
            <div className="p-2 border-b border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Insurance Charge</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.insuranceCharge)}</span>
            </div>

            <div className="p-2 border-b border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Crating Charge</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.cratingCharge)}</span>
            </div>
            <div className="p-2 border-b sm:border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Fuel Surcharge</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.fuelSurcharge)}</span>
            </div>
            <div className="p-2 border-b border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Demand Surcharge</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.demandSurcharge)}</span>
            </div>
            <div className="p-2 border-b border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Other Surcharge</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.otherSurcharge)}</span>
            </div>

            <div className="p-2 border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Discount</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.discount)}</span>
            </div>
            <div className="p-2 sm:border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">VAT</span>
              <span className="tabular-nums font-medium">{fmtNaira(shipment.vat)}</span>
            </div>
            <div className="p-2 border-r border-black/20">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Payment Method</span>
              <span className="font-semibold">{shipment.paymentMethod || 'Cash'}</span>
            </div>
            <div className="p-2 bg-neutral-100">
              <span className="block text-[10px] font-bold uppercase text-neutral-600">Total Amount</span>
              <span className="tabular-nums font-bold text-sm">{fmtNaira(shipment.fee)}</span>
            </div>
          </div>

          {shipment.paymentMethod === 'Bank Transfer' && (
            <BankPaymentDetails paperMode />
          )}

          <div
            className={`mt-6 grid gap-4 ${
              shipment.allowAckCopy ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
            }`}
          >
            <div className="border-t border-black pt-1 text-xs">Sender signature</div>
            <div className="border-t border-black pt-1 text-xs">Courier</div>
            <div className="border-t border-black pt-1 text-xs">Receiver signature and date</div>
            {shipment.allowAckCopy && (
              <div className="border-t border-black pt-1 text-xs">Acknowledge copy receipt</div>
            )}
          </div>
          <p className="mt-3 text-[11px] text-neutral-700">
            Gsglobal Logistics · 40 Ken Saro Wiwa Stadium Road, Port Harcourt · +234 906 766 2981 · info.gjoseph@gmail.com
          </p>

          {shipment.allowAckCopy && (
            <div className="mt-8 pt-6 border-t-2 border-dashed border-black">
              <div className="flex items-start justify-between gap-4 border-b-2 border-black pb-2.5">
                <div className="h-14">
                  <BrandLogo logoData={logoData} className="h-14 w-auto" forcePaper />
                </div>
                <div className="text-right font-display text-2xl font-bold leading-none">
                  ACKNOWLEDGEMENT COPY
                  <div className="mt-1 font-sans text-xs font-normal">{shipment.created}</div>
                  <div className="mt-1 inline-block border border-black px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-wider bg-neutral-100">
                    ACK COPY: {ackWaybillId}
                  </div>
                </div>
              </div>

              <div className="py-3 text-center border-b border-black">
                <svg
                  viewBox={`0 0 ${buildCode39Bars(ackWaybillId).totalWidth} 60`}
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`Barcode ${ackWaybillId}`}
                  className="mx-auto block h-16 w-full max-w-[380px]"
                >
                  {buildCode39Bars(ackWaybillId).bars.map((b, idx) => (
                    <rect key={idx} x={b.x} width={b.width} height={60} fill="#000" />
                  ))}
                </svg>
                <div className="mt-1.5 font-mono-tabular text-2xl font-bold tracking-[0.2em]">
                  {ackWaybillId}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-black text-xs">
                <div className="p-2 border-b sm:border-r border-black/30">
                  <span className="block text-[10px] font-bold uppercase text-neutral-600">Master Waybill Ref</span>
                  <div className="font-mono-tabular font-bold">{shipment.id}</div>
                </div>
                <div className="p-2 border-b border-black/30">
                  <span className="block text-[10px] font-bold uppercase text-neutral-600">Return Recipient (Sender)</span>
                  <div className="font-semibold">{shipment.sender}</div>
                  <div>{shipment.sphone}</div>
                  <div className="text-xs text-neutral-700">Origin: {shipment.ol}, {shipment.os}</div>
                </div>
                <div className="p-2 sm:border-r border-black/30">
                  <span className="block text-[10px] font-bold uppercase text-neutral-600">Consignment</span>
                  <div>{shipment.pieces || 1} pc(s) · {shipment.kg} kg · {shipment.packaging || 'Box'}</div>
                </div>
                <div className="p-2">
                  <span className="block text-[10px] font-bold uppercase text-neutral-600">Item Description</span>
                  <div>{shipment.item || 'Parcel'}</div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
                <div className="border-t border-black pt-1 text-xs">Sender signature</div>
                <div className="border-t border-black pt-1 text-xs">Courier</div>
                <div className="border-t border-black pt-1 text-xs">Receiver signature and date</div>
                <div className="border-t border-black pt-1 text-xs">Acknowledgement copy receipt</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
