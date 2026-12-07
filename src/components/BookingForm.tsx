import React, { useEffect, useMemo, useState } from 'react';
import {
  BOX_CRATING_OPTIONS,
  CRATING_FEES,
  DELIVERY_TYPE_OPTIONS,
  PACKAGING_OPTIONS,
  PAYMENT_METHOD_OPTIONS,
  STATES_LGAS,
  STATE_NAMES,
  calculateChargeTotals,
  calculateDeliveryFee,
} from '../data/nigeriaLgas';
import type { AccountType } from '../types/logistics';
import { BankPaymentDetails } from './BankPaymentDetails';

export interface BookingPayload {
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
}

export interface BookingFormProps {
  submitLabel: string;
  mode?: 'public' | 'staff';
  initialValues?: Partial<BookingPayload>;
  bookingRequestId?: string;
  onCancel?: () => void;
  onSubmit: (payload: BookingPayload & { bookingRequestId?: string }) => Promise<void>;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  submitLabel,
  mode = 'public',
  initialValues,
  bookingRequestId,
  onCancel,
  onSubmit,
}) => {
  const isStaffMode = mode === 'staff';
  const uidPrefix = isStaffMode ? 'staff-wb' : 'public-wb';

  // Account & Sender
  const [accountType, setAccountType] = useState<AccountType>(initialValues?.accountType ?? 'Walk-in');
  const [accountNumber, setAccountNumber] = useState(initialValues?.accountNumber ?? '');
  const [sender, setSender] = useState(initialValues?.sender ?? '');
  const [sphone, setSphone] = useState(initialValues?.sphone ?? '');
  const [os, setOs] = useState(initialValues?.os || 'Rivers');
  const [ol, setOl] = useState(initialValues?.ol || STATES_LGAS['Rivers'][0]);

  // Recipient
  const [receiver, setReceiver] = useState(initialValues?.receiver ?? '');
  const [rphone, setRphone] = useState(initialValues?.rphone ?? '');
  const [receiverEmail, setReceiverEmail] = useState(initialValues?.receiverEmail ?? '');
  const [addr, setAddr] = useState(initialValues?.addr ?? '');
  const [receiverCity, setReceiverCity] = useState(initialValues?.receiverCity ?? '');
  const [ds, setDs] = useState(initialValues?.ds ?? '');
  const [receiverCountry, setReceiverCountry] = useState(initialValues?.receiverCountry ?? 'Nigeria');

  // Shipment Information
  const [deliveryCity, setDeliveryCity] = useState(initialValues?.deliveryCity || initialValues?.ds || '');
  const [deliveryTown, setDeliveryTown] = useState(initialValues?.deliveryTown || initialValues?.dl || '');
  const [flyerNo, setFlyerNo] = useState(initialValues?.flyerNo ?? '');
  const [packaging, setPackaging] = useState<string>(initialValues?.packaging || 'Box');
  const [deliveryType, setDeliveryType] = useState<string>(initialValues?.deliveryType || '');
  const [boxCrating, setBoxCrating] = useState<string>(initialValues?.boxCrating || '');
  const [pieces, setPieces] = useState(String(initialValues?.pieces ?? '1'));
  const [kg, setKg] = useState(String(initialValues?.kg ?? '2'));
  const [item, setItem] = useState(initialValues?.item ?? '');
  const [allowAckCopy, setAllowAckCopy] = useState(initialValues?.allowAckCopy ?? false);

  useEffect(() => {
    if (initialValues) {
      if (initialValues.accountType) setAccountType(initialValues.accountType);
      if (initialValues.accountNumber !== undefined) setAccountNumber(initialValues.accountNumber);
      if (initialValues.sender !== undefined) setSender(initialValues.sender);
      if (initialValues.sphone !== undefined) setSphone(initialValues.sphone);
      if (initialValues.os) {
        setOs(initialValues.os);
        setOl(initialValues.ol || (STATES_LGAS[initialValues.os] ?? [])[0] || '');
      }
      if (initialValues.receiver !== undefined) setReceiver(initialValues.receiver);
      if (initialValues.rphone !== undefined) setRphone(initialValues.rphone);
      if (initialValues.receiverEmail !== undefined) setReceiverEmail(initialValues.receiverEmail);
      if (initialValues.addr !== undefined) setAddr(initialValues.addr);
      if (initialValues.receiverCity !== undefined) setReceiverCity(initialValues.receiverCity);
      if (initialValues.ds) setDs(initialValues.ds);
      if (initialValues.deliveryCity) setDeliveryCity(initialValues.deliveryCity);
      if (initialValues.deliveryTown) setDeliveryTown(initialValues.deliveryTown);
      if (initialValues.flyerNo !== undefined) setFlyerNo(initialValues.flyerNo);
      if (initialValues.packaging) setPackaging(initialValues.packaging);
      if (initialValues.deliveryType) setDeliveryType(initialValues.deliveryType);
      if (initialValues.boxCrating) setBoxCrating(initialValues.boxCrating);
      if (initialValues.pieces !== undefined) setPieces(String(initialValues.pieces));
      if (initialValues.kg !== undefined) setKg(String(initialValues.kg));
      if (initialValues.item !== undefined) setItem(initialValues.item);
      if (initialValues.allowAckCopy !== undefined) setAllowAckCopy(initialValues.allowAckCopy);
    }
  }, [initialValues]);

  // Payment Information
  const [declaredValue, setDeclaredValue] = useState('0');
  const [onforwardingCharge, setOnforwardingCharge] = useState('0');
  const [insuranceOverride, setInsuranceOverride] = useState<string | null>(null);
  const [cratingOverride, setCratingOverride] = useState<string | null>(null);
  const [fuelSurcharge, setFuelSurcharge] = useState('0');
  const [demandSurcharge, setDemandSurcharge] = useState('0');
  const [otherSurcharge, setOtherSurcharge] = useState('0');
  const [serviceOverride, setServiceOverride] = useState<string | null>(null);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [vatOverride, setVatOverride] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const originLgas = STATES_LGAS[os] ?? [];
  const activeDestState = deliveryCity || ds || 'Lagos';
  const deliveryTownOptions = STATES_LGAS[deliveryCity || ds] ?? [];

  const serviceTier: 'Standard' | 'Express' =
    deliveryType.toLowerCase().includes('express') ||
    deliveryType.toLowerCase().includes('same-day') ||
    deliveryType.toLowerCase().includes('priority')
      ? 'Express'
      : 'Standard';

  const autoServiceCharge = useMemo(
    () =>
      calculateDeliveryFee({
        kg,
        pieces,
        originState: os,
        originLga: ol,
        destState: activeDestState,
        destLga: deliveryTown || deliveryTownOptions[0] || '',
        service: serviceTier,
      }),
    [kg, pieces, os, ol, activeDestState, deliveryTown, deliveryTownOptions, serviceTier],
  );

  const declaredValNum = Math.max(0, Math.round(Number(declaredValue) || 0));
  const autoInsurance = declaredValNum > 0 ? Math.max(500, Math.round(declaredValNum * 0.015)) : 0;
  const autoCrating = CRATING_FEES[boxCrating] ?? 0;

  const effectiveServiceCharge =
    isStaffMode && serviceOverride !== null ? Number(serviceOverride) || 0 : autoServiceCharge;
  const effectiveInsurance =
    isStaffMode && insuranceOverride !== null ? Number(insuranceOverride) || 0 : autoInsurance;
  const effectiveCrating =
    isStaffMode && cratingOverride !== null ? Number(cratingOverride) || 0 : autoCrating;

  const chargeTotals = useMemo(
    () =>
      calculateChargeTotals({
        declaredValue: declaredValNum,
        onforwardingCharge: isStaffMode ? Number(onforwardingCharge) || 0 : 0,
        insuranceCharge: effectiveInsurance,
        cratingCharge: effectiveCrating,
        fuelSurcharge: isStaffMode ? Number(fuelSurcharge) || 0 : 0,
        demandSurcharge: isStaffMode ? Number(demandSurcharge) || 0 : 0,
        otherSurcharge: isStaffMode ? Number(otherSurcharge) || 0 : 0,
        serviceCharge: effectiveServiceCharge,
        discount: isStaffMode ? Number(discount) || 0 : 0,
        vat: isStaffMode && vatOverride !== null ? Number(vatOverride) || 0 : undefined,
      }),
    [
      declaredValNum,
      isStaffMode,
      onforwardingCharge,
      effectiveInsurance,
      effectiveCrating,
      fuelSurcharge,
      demandSurcharge,
      otherSurcharge,
      effectiveServiceCharge,
      discount,
      vatOverride,
    ],
  );

  const handleOriginStateChange = (nextState: string) => {
    setOs(nextState);
    setOl((STATES_LGAS[nextState] ?? [])[0] ?? '');
  };

  const handleRecipientStateChange = (nextState: string) => {
    setDs(nextState);
    setDeliveryCity(nextState);
    setDeliveryTown('');
  };

  const handleDeliveryCityChange = (nextCity: string) => {
    setDeliveryCity(nextCity);
    if (!ds && nextCity) {
      setDs(nextCity);
    }
    setDeliveryTown('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const piecesCount = Math.round(Number(pieces) || 0);
    const weightVal = Number(kg) || 0;

    if (!sender.trim() || !sphone.trim()) {
      setErrorMsg('Enter the sender name / company and phone number.');
      return;
    }
    if (accountType === 'Corporates' && !accountNumber.trim()) {
      setErrorMsg('Enter the corporate account number.');
      return;
    }
    if (!receiver.trim() || !rphone.trim() || !addr.trim() || !receiverCity.trim() || !ds) {
      setErrorMsg('Complete all required (*) Recipient Information fields.');
      return;
    }
    if (!deliveryCity || !deliveryTown || !packaging || !deliveryType || !boxCrating || piecesCount < 1 || weightVal <= 0) {
      setErrorMsg('Complete all required (*) Shipment Information fields, including Pieces and Weight.');
      return;
    }
    if (!paymentMethod) {
      setErrorMsg('Select a Payment Method (*).');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        accountType,
        accountNumber: accountNumber.trim(),
        sender: sender.trim(),
        sphone: sphone.trim(),
        receiver: receiver.trim(),
        rphone: rphone.trim(),
        receiverEmail: receiverEmail.trim(),
        os,
        ol,
        ds,
        dl: deliveryTown,
        addr: addr.trim(),
        receiverCity: receiverCity.trim(),
        receiverCountry: receiverCountry.trim() || 'Nigeria',
        deliveryCity,
        deliveryTown,
        flyerNo: flyerNo.trim(),
        packaging,
        deliveryType,
        boxCrating,
        pieces: piecesCount,
        item: item.trim() || 'Parcel',
        kg: String(weightVal),
        allowAckCopy,
        svc: serviceTier,
        declaredValue: chargeTotals.declaredValue,
        onforwardingCharge: chargeTotals.onforwardingCharge,
        insuranceCharge: chargeTotals.insuranceCharge,
        cratingCharge: chargeTotals.cratingCharge,
        fuelSurcharge: chargeTotals.fuelSurcharge,
        demandSurcharge: chargeTotals.demandSurcharge,
        otherSurcharge: chargeTotals.otherSurcharge,
        serviceCharge: chargeTotals.serviceCharge,
        discount: chargeTotals.discount,
        paymentMethod,
        vat: chargeTotals.vat,
        bookingRequestId,
      });

      setAccountNumber('');
      setSender('');
      setSphone('');
      setReceiver('');
      setRphone('');
      setReceiverEmail('');
      setAddr('');
      setReceiverCity('');
      setDs('');
      setDeliveryCity('');
      setDeliveryTown('');
      setFlyerNo('');
      setPackaging('Box');
      setDeliveryType('');
      setBoxCrating('');
      setPieces('1');
      setKg('2');
      setItem('');
      setAllowAckCopy(false);
      setDeclaredValue('0');
      setOnforwardingCharge('0');
      setInsuranceOverride(null);
      setCratingOverride(null);
      setFuelSurcharge('0');
      setDemandSurcharge('0');
      setOtherSurcharge('0');
      setServiceOverride(null);
      setDiscount('0');
      setPaymentMethod('');
      setVatOverride(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create waybill.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm text-[#12263f] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5a300]';
  const readonlyInputClass =
    'w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0b1522] px-3 py-2 text-sm text-slate-700 dark:text-slate-300 tabular-nums';
  const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';
  const sectionTitleClass =
    'font-display text-lg font-bold tracking-wide text-[#12263f] dark:text-amber-300 border-b border-slate-200 dark:border-slate-800 pb-2 mb-3.5';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* 1. Account & Sender Information */}
      <div>
        <h3 className={sectionTitleClass}>Account &amp; Sender Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-acct-type`}>
              Account type
            </label>
            <select
              id={`${uidPrefix}-acct-type`}
              value={accountType}
              onChange={(e) =>
                setAccountType(e.target.value === 'Corporates' ? 'Corporates' : 'Walk-in')
              }
              className={inputClass}
            >
              <option value="Walk-in">Walk-in</option>
              <option value="Corporates">Corporates</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-acct-no`}>
              Account Number{accountType === 'Corporates' ? ' *' : ''}
            </label>
            <input
              id={`${uidPrefix}-acct-no`}
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={accountType === 'Corporates' ? 'e.g. GSG-CORP-1042' : 'Optional for walk-in'}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-sender`}>
              First Name / Company *
            </label>
            <input
              id={`${uidPrefix}-sender`}
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="Sender full name or company"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-sphone`}>
              Phone Number *
            </label>
            <input
              id={`${uidPrefix}-sphone`}
              type="tel"
              value={sphone}
              onChange={(e) => setSphone(e.target.value)}
              placeholder="+234..."
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-os`}>
              Origin State *
            </label>
            <select
              id={`${uidPrefix}-os`}
              value={os}
              onChange={(e) => handleOriginStateChange(e.target.value)}
              className={inputClass}
            >
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-ol`}>
              Origin LGA *
            </label>
            <select
              id={`${uidPrefix}-ol`}
              value={ol}
              onChange={(e) => setOl(e.target.value)}
              className={inputClass}
            >
              {originLgas.map((lga) => (
                <option key={lga} value={lga}>
                  {lga}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. Recipient Information */}
      <div>
        <h3 className={sectionTitleClass}>Recipient Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-receiver`}>
              Name *
            </label>
            <input
              id={`${uidPrefix}-receiver`}
              type="text"
              value={receiver}
              onChange={(e) => setReceiver(e.target.value)}
              placeholder="Recipient full name"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-rphone`}>
              Phone Number *
            </label>
            <input
              id={`${uidPrefix}-rphone`}
              type="tel"
              value={rphone}
              onChange={(e) => setRphone(e.target.value)}
              placeholder="+234..."
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-remail`}>
              Email Address
            </label>
            <input
              id={`${uidPrefix}-remail`}
              type="email"
              value={receiverEmail}
              onChange={(e) => setReceiverEmail(e.target.value)}
              placeholder="recipient@example.com"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className={labelClass} htmlFor={`${uidPrefix}-addr`}>
              Delivery Address *
            </label>
            <input
              id={`${uidPrefix}-addr`}
              type="text"
              value={addr}
              onChange={(e) => setAddr(e.target.value)}
              placeholder="Street number, building, landmark"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-rcity`}>
              City *
            </label>
            <input
              id={`${uidPrefix}-rcity`}
              type="text"
              value={receiverCity}
              onChange={(e) => setReceiverCity(e.target.value)}
              placeholder="e.g. Ikeja, Port Harcourt, Wuse"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-ds`}>
              State *
            </label>
            <select
              id={`${uidPrefix}-ds`}
              value={ds}
              onChange={(e) => handleRecipientStateChange(e.target.value)}
              className={inputClass}
            >
              <option value="">Please Select</option>
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-country`}>
              Country
            </label>
            <input
              id={`${uidPrefix}-country`}
              type="text"
              value={receiverCountry}
              onChange={(e) => setReceiverCountry(e.target.value)}
              placeholder="Nigeria"
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* 3. Shipment Information */}
      <div>
        <h3 className={sectionTitleClass}>Shipment Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-del-city`}>
              Delivery City *
            </label>
            <select
              id={`${uidPrefix}-del-city`}
              value={deliveryCity}
              onChange={(e) => handleDeliveryCityChange(e.target.value)}
              className={inputClass}
            >
              <option value="">Please Select</option>
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-del-town`}>
              Delivery Town *
            </label>
            <select
              id={`${uidPrefix}-del-town`}
              value={deliveryTown}
              onChange={(e) => setDeliveryTown(e.target.value)}
              className={inputClass}
            >
              <option value="">Please Select</option>
              {deliveryTownOptions.map((lga) => (
                <option key={lga} value={lga}>
                  {lga}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-flyer`}>
              Flyer No
            </label>
            <input
              id={`${uidPrefix}-flyer`}
              type="text"
              value={flyerNo}
              onChange={(e) => setFlyerNo(e.target.value)}
              placeholder="Optional flyer / seal tag"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-packaging`}>
              Packaging *
            </label>
            <select
              id={`${uidPrefix}-packaging`}
              value={packaging}
              onChange={(e) => setPackaging(e.target.value)}
              className={inputClass}
            >
              {PACKAGING_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-del-type`}>
              Delivery Type *
            </label>
            <select
              id={`${uidPrefix}-del-type`}
              value={deliveryType}
              onChange={(e) => setDeliveryType(e.target.value)}
              className={inputClass}
            >
              <option value="">Please Select</option>
              {DELIVERY_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-crating`}>
              Box/Crating *
            </label>
            <select
              id={`${uidPrefix}-crating`}
              value={boxCrating}
              onChange={(e) => {
                setBoxCrating(e.target.value);
                setCratingOverride(null);
              }}
              className={inputClass}
            >
              <option value="">Please Select</option>
              {BOX_CRATING_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-pieces`}>
              Pieces *
            </label>
            <input
              id={`${uidPrefix}-pieces`}
              type="number"
              min="1"
              step="1"
              value={pieces}
              onChange={(e) => setPieces(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-kg`}>
              Weight (kg) *
            </label>
            <input
              id={`${uidPrefix}-kg`}
              type="number"
              min="0.5"
              step="0.5"
              value={kg}
              onChange={(e) => setKg(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className={labelClass} htmlFor={`${uidPrefix}-item`}>
              Content Description
            </label>
            <input
              id={`${uidPrefix}-item`}
              type="text"
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="Electronics, documents, spare parts, clothing..."
              className={inputClass}
            />
          </div>
          <div className="flex items-end pb-1">
            <label
              htmlFor={`${uidPrefix}-ack`}
              className="inline-flex min-h-[42px] w-full items-center gap-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm font-medium text-[#12263f] dark:text-slate-100 cursor-pointer"
            >
              <input
                id={`${uidPrefix}-ack`}
                type="checkbox"
                checked={allowAckCopy}
                onChange={(e) => setAllowAckCopy(e.target.checked)}
                className="h-4 w-4 accent-[#12263f] dark:accent-[#f5a300]"
              />
              <span>Allow Acknowledge Copy?</span>
            </label>
          </div>
        </div>
      </div>

      {/* 4. Payment Information */}
      <div>
        <h3 className={sectionTitleClass}>Payment Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-declared`}>
              Declared Value (₦)
            </label>
            <input
              id={`${uidPrefix}-declared`}
              type="number"
              min="0"
              step="100"
              value={declaredValue}
              onChange={(e) => setDeclaredValue(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-onforwarding`}>
              Onforwarding Charge (₦)
            </label>
            <input
              id={`${uidPrefix}-onforwarding`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? onforwardingCharge : '0'}
              onChange={(e) => setOnforwardingCharge(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-insurance`}>
              Insurance Charge (₦)
            </label>
            <input
              id={`${uidPrefix}-insurance`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? (insuranceOverride ?? String(autoInsurance)) : String(autoInsurance)}
              onChange={(e) => setInsuranceOverride(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-crating-chg`}>
              Crating Charge (₦)
            </label>
            <input
              id={`${uidPrefix}-crating-chg`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? (cratingOverride ?? String(autoCrating)) : String(autoCrating)}
              onChange={(e) => setCratingOverride(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-fuel`}>
              Fuel Surcharge (₦)
            </label>
            <input
              id={`${uidPrefix}-fuel`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? fuelSurcharge : '0'}
              onChange={(e) => setFuelSurcharge(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-demand`}>
              Demand Surcharge (₦)
            </label>
            <input
              id={`${uidPrefix}-demand`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? demandSurcharge : '0'}
              onChange={(e) => setDemandSurcharge(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-other`}>
              Other Surcharge (₦)
            </label>
            <input
              id={`${uidPrefix}-other`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? otherSurcharge : '0'}
              onChange={(e) => setOtherSurcharge(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-svc-chg`}>
              Service Charge (₦)
            </label>
            <input
              id={`${uidPrefix}-svc-chg`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? (serviceOverride ?? String(autoServiceCharge)) : String(autoServiceCharge)}
              onChange={(e) => setServiceOverride(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-discount`}>
              Discount (₦)
            </label>
            <input
              id={`${uidPrefix}-discount`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? discount : '0'}
              onChange={(e) => setDiscount(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-pay-method`}>
              Payment Method *
            </label>
            <select
              id={`${uidPrefix}-pay-method`}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className={inputClass}
            >
              <option value="">Please Select</option>
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${uidPrefix}-vat`}>
              VAT (7.5%) (₦)
            </label>
            <input
              id={`${uidPrefix}-vat`}
              type="number"
              min="0"
              readOnly={!isStaffMode}
              value={isStaffMode ? (vatOverride ?? String(chargeTotals.vat)) : String(chargeTotals.vat)}
              onChange={(e) => setVatOverride(e.target.value)}
              className={isStaffMode ? `${inputClass} tabular-nums` : readonlyInputClass}
            />
          </div>
          <div className="rounded-lg border border-[#12263f]/20 dark:border-amber-400/30 bg-[#12263f]/5 dark:bg-amber-400/10 px-3.5 py-2 flex flex-col justify-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Total Amount
            </span>
            <span className="font-display text-2xl font-bold text-[#12263f] dark:text-[#f5a300] tabular-nums">
              ₦{chargeTotals.totalAmount.toLocaleString('en-NG')}
            </span>
          </div>
        </div>

        {paymentMethod === 'Bank Transfer' && (
          <div className="mt-4">
            <BankPaymentDetails compact />
          </div>
        )}
      </div>

      {errorMsg && (
        <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-6 py-2.5 text-sm font-semibold text-white dark:text-[#12263f] hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
        >
          {submitting ? 'Processing waybill...' : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
