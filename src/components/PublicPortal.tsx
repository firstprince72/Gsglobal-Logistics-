import React, { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  MapPin,
  Moon,
  PackageCheck,
  Search,
  Send,
  Sparkles,
  Sun,
  Truck,
} from 'lucide-react';
import { FLOW, PACKAGING_OPTIONS, STATE_NAMES, STATES_LGAS } from '../data/nigeriaLgas';
import type { BookingRequest, PublicTracking, RouteIntelResult } from '../types/logistics';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface PublicPortalProps {
  logoData: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenStaff: () => void;
}

const SERVICES = [
  {
    num: '01',
    title: 'Express parcel',
    desc: 'Next-day between major cities: Lagos, Abuja, Port Harcourt, Kano, Ibadan, and Enugu.',
  },
  {
    num: '02',
    title: 'Inter-state delivery',
    desc: 'Scheduled 2 to 4 day delivery to every state capital and its surrounding LGAs.',
  },
  {
    num: '03',
    title: 'Inter-city and intra-city',
    desc: 'Same-day bike and van dispatch within your city, plus dedicated city-to-city runs.',
  },
  {
    num: '04',
    title: 'Freight and haulage',
    desc: 'Pallets, bulk commercial cargo, and dedicated trucks for enterprise consignors.',
  },
  {
    num: '05',
    title: 'E-commerce fulfilment',
    desc: 'Store pick-up, pay-on-delivery reconciliation, and structured returns handling.',
  },
  {
    num: '06',
    title: 'Documents and cheques',
    desc: 'Tamper-evident envelopes with recipient signature and proof of delivery on receipt.',
  },
];

export const PublicPortal: React.FC<PublicPortalProps> = ({
  logoData,
  isDark,
  onToggleTheme,
  onOpenStaff,
}) => {
  const [trackQuery, setTrackQuery] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingResult, setTrackingResult] = useState<PublicTracking | null>(null);
  const [trackingError, setTrackingError] = useState('');

  // Visitor Delivery Booking Form State
  const [bSender, setBSender] = useState('');
  const [bSphone, setBSphone] = useState('');
  const [bOriginState, setBOriginState] = useState('Rivers');
  const [bOriginLga, setBOriginLga] = useState((STATES_LGAS['Rivers'] ?? [])[0] ?? '');

  const [bReceiver, setBReceiver] = useState('');
  const [bRphone, setBRphone] = useState('');
  const [bReceiverEmail, setBReceiverEmail] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bReceiverCity, setBReceiverCity] = useState('');
  const [bDestState, setBDestState] = useState('');
  const [bDestLga, setBDestLga] = useState('');

  const [bPieces, setBPieces] = useState('1');
  const [bPackaging, setBPackaging] = useState('Box');
  const [bItem, setBItem] = useState('');
  const [bEstimatedKg, setBEstimatedKg] = useState('2');
  const [bNotes, setBNotes] = useState('');

  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState<BookingRequest | null>(null);

  const [coverageState, setCoverageState] = useState('Rivers');

  const [intelOrigin, setIntelOrigin] = useState('Rivers');
  const [intelDest, setIntelDest] = useState('Lagos');
  const [intelQuestion, setIntelQuestion] = useState('');
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelResult, setIntelResult] = useState<RouteIntelResult | null>(null);
  const [intelError, setIntelError] = useState('');

  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const coverageLgas = STATES_LGAS[coverageState] ?? [];
  const bOriginLgas = STATES_LGAS[bOriginState] ?? [];
  const bDestLgas = STATES_LGAS[bDestState] ?? [];

  const handleOriginStateChange = (nextState: string) => {
    setBOriginState(nextState);
    setBOriginLga((STATES_LGAS[nextState] ?? [])[0] ?? '');
  };

  const handleDestStateChange = (nextState: string) => {
    setBDestState(nextState);
    setBDestLga((STATES_LGAS[nextState] ?? [])[0] ?? '');
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError('');
    if (!bSender.trim() || !bSphone.trim()) {
      setBookingError('Please enter your full name or company and phone number.');
      return;
    }
    if (!bReceiver.trim() || !bRphone.trim() || !bAddress.trim() || !bDestState) {
      setBookingError('Please complete all required recipient fields (*).');
      return;
    }

    setBookingLoading(true);
    try {
      const res = await fetch('/api/booking-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: bSender.trim(),
          sphone: bSphone.trim(),
          originState: bOriginState,
          originLga: bOriginLga,
          receiver: bReceiver.trim(),
          rphone: bRphone.trim(),
          receiverEmail: bReceiverEmail.trim(),
          address: bAddress.trim(),
          receiverCity: bReceiverCity.trim(),
          destState: bDestState,
          destLga: bDestLga,
          pieces: Math.max(1, Math.round(Number(bPieces) || 1)),
          packaging: bPackaging,
          item: bItem.trim() || 'Parcel',
          estimatedKg: bEstimatedKg,
          notes: bNotes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || 'Failed to submit booking request.');
        return;
      }

      setBookingSuccess(data as BookingRequest);
      setBSender('');
      setBSphone('');
      setBReceiver('');
      setBRphone('');
      setBReceiverEmail('');
      setBAddress('');
      setBReceiverCity('');
      setBDestState('');
      setBDestLga('');
      setBPieces('1');
      setBPackaging('Box');
      setBItem('');
      setBEstimatedKg('2');
      setBNotes('');
    } catch {
      setBookingError('Network error while submitting booking. Please try again.');
    } finally {
      setBookingLoading(false);
    }
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = trackQuery.trim().toUpperCase();
    setTrackingError('');
    setTrackingResult(null);
    if (!id) return;

    setTrackingLoading(true);
    try {
      const res = await fetch(`/api/tracking/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) {
        setTrackingError(data.error || `No shipment found for ${id}.`);
        return;
      }
      setTrackingResult(data as PublicTracking);
    } catch {
      setTrackingError('Unable to reach tracking server. Check your connection and try again.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleRouteIntel = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntelError('');
    setIntelLoading(true);
    try {
      const res = await fetch('/api/intel/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originState: intelOrigin,
          destState: intelDest,
          query: intelQuestion,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setIntelError(data.error || 'Unable to fetch route intelligence.');
        return;
      }
      setIntelResult(data as RouteIntelResult);
    } catch {
      setIntelError('Network error while checking route conditions.');
    } finally {
      setIntelLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#13233a]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            aria-label="Gsglobal Logistics"
            className="flex items-center whitespace-nowrap shrink-0"
          >
            <BrandLogo logoData={logoData} className="h-10 w-auto" />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a href="#services" className="hover:text-[#12263f] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Services
            </a>
            <a href="#book" className="hover:text-[#12263f] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Book a delivery
            </a>
            <a href="#route-intel" className="hover:text-[#12263f] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Route Intel
            </a>
            <a href="#coverage" className="hover:text-[#12263f] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Coverage
            </a>
            <a href="#contact" className="hover:text-[#12263f] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={onOpenStaff}
              className="inline-flex min-h-[40px] items-center whitespace-nowrap shrink-0 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] hover:opacity-95 cursor-pointer"
            >
              Staff login
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="bg-[#12263f] text-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-medium text-amber-300 tracking-wide">
              36 States &amp; FCT · 774 Local Government Areas
            </p>
            <h1 className="mt-2 font-display text-4xl sm:text-6xl font-bold leading-[1.02] text-balance">
              Every local government area. One waybill.
            </h1>
            <p className="mt-4 max-w-xl text-base sm:text-lg text-slate-300">
              Gsglobal Logistics delivers parcels, documents, and freight door-to-door across Nigeria from our Port Harcourt hub and nationwide dispatch network.
            </p>

            {/* Shipment Tracking Card */}
            <form
              onSubmit={handleTrackSubmit}
              className="mt-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-[#12263f] shadow-lg"
            >
              <label htmlFor="track-input" className="block text-sm font-semibold mb-2">
                Track your shipment
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="track-input"
                  type="text"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="Waybill number, e.g. E31401135221"
                  autoComplete="off"
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono-tabular text-[#12263f] placeholder:font-sans placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5a300]"
                />
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#12263f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1a3556] disabled:opacity-60 cursor-pointer"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  {trackingLoading ? 'Checking...' : 'Track'}
                </button>
              </div>

              {trackingError && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                  <strong>{trackingError}</strong>
                  <p className="mt-0.5 text-red-700">Check the 12-character number on your waybill and try again.</p>
                </div>
              )}

              {trackingResult && (
                <div className="mt-4 pt-4 border-t border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#12263f]">
                      <CheckCircle2
                        className={`h-4 w-4 ${trackingResult.status === 6 ? 'text-emerald-600' : 'text-amber-600'}`}
                        aria-hidden="true"
                      />
                      <span>{FLOW[trackingResult.status] ?? FLOW[0]}</span>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                      {trackingResult.id} · {trackingResult.svc}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">
                    <strong>{trackingResult.os} to {trackingResult.ds}</strong> · {trackingResult.pieces || 1} pc(s) ({trackingResult.kg} kg, {trackingResult.packaging || 'Box'}) · for {trackingResult.receiver}
                  </p>

                  <ol className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                    {[...trackingResult.ev].reverse().map((ev, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm">
                        <span
                          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                            i === 0 ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="font-semibold text-[#12263f]">{ev.s}</div>
                          <div className="text-xs text-slate-500">
                            {ev.t}
                            {ev.l ? ` · ${ev.l}` : ''}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>

                  {(trackingResult.pod || trackingResult.rby || trackingResult.podn) && (
                    <div className="mt-3 pt-3 border-t border-slate-200 text-sm">
                      <p className="font-semibold text-[#12263f]">
                        Proof of delivery
                        {trackingResult.rby ? ` · received by ${trackingResult.rby}` : ''}
                        {trackingResult.podt ? ` (${trackingResult.podt})` : ''}
                      </p>
                      {trackingResult.podn && (
                        <p className="mt-1 text-slate-600">{trackingResult.podn}</p>
                      )}
                      {trackingResult.pod && (
                        <img
                          src={trackingResult.pod}
                          alt="Proof of delivery"
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-56 rounded-lg border border-slate-200 object-contain"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>

          <div className="lg:col-span-5 flex flex-col">
            <div className="relative flex-1 min-h-[260px] lg:h-full overflow-hidden rounded-xl border border-white/15 bg-[#0f1d30]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_nigeria_logistics_1796462135945.jpg"
                  alt="Gsglobal Logistics dispatch hub loading parcels into interstate courier vans"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#162d4c] to-[#0b1522] p-8 text-center">
                  <Truck className="h-12 w-12 text-amber-400" aria-hidden="true" />
                  <p className="mt-3 font-display text-2xl font-bold">Nationwide Dispatch Network</p>
                  <p className="mt-1 text-sm text-slate-300">Port Harcourt · Lagos · Abuja · Kano</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                <p className="text-xs font-medium text-amber-300">Port Harcourt Head Office</p>
                <p className="mt-0.5 text-sm font-semibold">
                  Scheduled interstate manifests &amp; door-to-door courier across 774 LGAs.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section id="services" className="py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#12263f] dark:text-white">
            What we deliver
          </h2>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Pick the dispatch speed and vehicle capacity that fits the consignment.
          </p>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SERVICES.map((svc, idx) => (
              <div
                key={svc.num}
                className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-6 ${
                  idx === 0 ? 'md:col-span-2 lg:col-span-1' : ''
                }`}
              >
                <span className="font-mono-tabular text-xs font-semibold text-[#c9541d] dark:text-[#f5a300]">
                  {svc.num}
                </span>
                <h3 className="mt-1.5 font-display text-2xl font-bold text-[#12263f] dark:text-white">
                  {svc.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {svc.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Reinstated Book a Delivery Section */}
      <section
        id="book"
        className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] py-14 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#c9541d] dark:text-[#f5a300]">
                Door-to-door courier &amp; freight
              </span>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#12263f] dark:text-white">
                Book a delivery
              </h2>
              <p className="mt-1 text-slate-600 dark:text-slate-300 max-w-2xl">
                Fill in your pickup and recipient information. Once submitted, our dispatch team will review your consignment, determine the billing and surcharges, and generate your official tracking waybill.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <PackageCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Direct to Dispatch Desk
            </div>
          </div>

          <div className="mt-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f8fafc] dark:bg-[#0b1522] p-5 sm:p-7">
            {bookingSuccess ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 p-6 text-[#12263f] dark:text-slate-100">
                <div className="flex items-start gap-3.5">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-2xl font-bold text-emerald-900 dark:text-emerald-200">
                      Booking Request Submitted!
                    </h3>
                    <p className="mt-1 font-mono-tabular text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                      Reference Code: <span className="underline decoration-2">{bookingSuccess.id}</span>
                    </p>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
                      Thank you, <strong>{bookingSuccess.sender}</strong>. We have received your delivery request for <strong>{bookingSuccess.receiver}</strong> in <strong>{bookingSuccess.destState}</strong> ({bookingSuccess.pieces} piece(s) · {bookingSuccess.item}).
                    </p>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      Our dispatch administrators have been prompted to review the details, calculate the final service &amp; surcharge billing, and generate your official tracking waybill. You can track updates using this reference or contact support at <a href="tel:+2349067662981" className="underline font-semibold">+234 906 766 2981</a>.
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setBookingSuccess(null)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer"
                      >
                        Book another delivery
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="space-y-6">
                {/* 1. SENDER INFORMATION */}
                <div>
                  <h3 className="font-display text-lg font-bold text-[#12263f] dark:text-amber-300 border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
                    Sender Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-sender">
                        Your Full Name / Company *
                      </label>
                      <input
                        id="pub-sender"
                        type="text"
                        required
                        value={bSender}
                        onChange={(e) => setBSender(e.target.value)}
                        placeholder="e.g. John Doe or Prime Energy Ltd"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-sphone">
                        Phone Number *
                      </label>
                      <input
                        id="pub-sphone"
                        type="tel"
                        required
                        value={bSphone}
                        onChange={(e) => setBSphone(e.target.value)}
                        placeholder="0803 123 4567 or +234..."
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-os">
                        Pickup / Origin State *
                      </label>
                      <select
                        id="pub-os"
                        value={bOriginState}
                        onChange={(e) => handleOriginStateChange(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        {STATE_NAMES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-ol">
                        Pickup Town / LGA *
                      </label>
                      <select
                        id="pub-ol"
                        value={bOriginLga}
                        onChange={(e) => setBOriginLga(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        {bOriginLgas.map((lga) => (
                          <option key={lga} value={lga}>{lga}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. RECIPIENT INFORMATION */}
                <div>
                  <h3 className="font-display text-lg font-bold text-[#12263f] dark:text-amber-300 border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
                    Recipient Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-receiver">
                        Recipient Name *
                      </label>
                      <input
                        id="pub-receiver"
                        type="text"
                        required
                        value={bReceiver}
                        onChange={(e) => setBReceiver(e.target.value)}
                        placeholder="Recipient full name"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-rphone">
                        Recipient Phone Number *
                      </label>
                      <input
                        id="pub-rphone"
                        type="tel"
                        required
                        value={bRphone}
                        onChange={(e) => setBRphone(e.target.value)}
                        placeholder="0802 345 6789 or +234..."
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-remail">
                        Recipient Email Address (Optional)
                      </label>
                      <input
                        id="pub-remail"
                        type="email"
                        value={bReceiverEmail}
                        onChange={(e) => setBReceiverEmail(e.target.value)}
                        placeholder="recipient@example.com"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-addr">
                        Delivery Street Address *
                      </label>
                      <input
                        id="pub-addr"
                        type="text"
                        required
                        value={bAddress}
                        onChange={(e) => setBAddress(e.target.value)}
                        placeholder="House number, street name, estate, landmark"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-rcity">
                        Delivery City / Area *
                      </label>
                      <input
                        id="pub-rcity"
                        type="text"
                        required
                        value={bReceiverCity}
                        onChange={(e) => setBReceiverCity(e.target.value)}
                        placeholder="e.g. Ikeja, Lekki, Wuse, GRA"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-ds">
                        Destination State *
                      </label>
                      <select
                        id="pub-ds"
                        required
                        value={bDestState}
                        onChange={(e) => handleDestStateChange(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        <option value="">Please Select State</option>
                        {STATE_NAMES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-dl">
                        Destination LGA (Optional)
                      </label>
                      <select
                        id="pub-dl"
                        value={bDestLga}
                        onChange={(e) => setBDestLga(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        <option value="">Please Select LGA</option>
                        {bDestLgas.map((lga) => (
                          <option key={lga} value={lga}>{lga}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3. CONSIGNMENT DETAILS */}
                <div>
                  <h3 className="font-display text-lg font-bold text-[#12263f] dark:text-amber-300 border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
                    Consignment Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-pieces">
                        Number of Pieces *
                      </label>
                      <input
                        id="pub-pieces"
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={bPieces}
                        onChange={(e) => setBPieces(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-packaging">
                        Packaging Type *
                      </label>
                      <select
                        id="pub-packaging"
                        value={bPackaging}
                        onChange={(e) => setBPackaging(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        {PACKAGING_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-kg">
                        Estimated Weight (kg)
                      </label>
                      <input
                        id="pub-kg"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={bEstimatedKg}
                        onChange={(e) => setBEstimatedKg(e.target.value)}
                        placeholder="e.g. 2.5"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-item">
                        Content Description *
                      </label>
                      <input
                        id="pub-item"
                        type="text"
                        required
                        value={bItem}
                        onChange={(e) => setBItem(e.target.value)}
                        placeholder="e.g. Spare parts, clothing, documents"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300" htmlFor="pub-notes">
                        Special Instructions / Pickup Notes (Optional)
                      </label>
                      <input
                        id="pub-notes"
                        type="text"
                        value={bNotes}
                        onChange={(e) => setBNotes(e.target.value)}
                        placeholder="Gate code, landmark, fragile handling, preferred pickup time..."
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {bookingError && (
                  <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">
                    {bookingError}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Admin billing workflow: Our team receives this request, verifies dimensions and crating, bills the consignment, and creates your waybill.
                  </p>
                  <button
                    type="submit"
                    disabled={bookingLoading}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-6 py-2.5 text-sm font-semibold text-white dark:text-[#12263f] hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {bookingLoading ? 'Submitting request...' : 'Submit Delivery Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Live Route & Transit Intelligence (Google Search Grounding) */}
      <section
        id="route-intel"
        className="py-14 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#12263f] dark:text-white">
                Live interstate route intelligence
              </h2>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                Check real-time Nigerian highway corridors, weather advisories, and transit estimates grounded in Google Search data.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-[#c9541d] dark:text-[#f5a300]" aria-hidden="true" />
              Google Search Grounded
            </span>
          </div>

          <form
            onSubmit={handleRouteIntel}
            className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300" htmlFor="intel-origin">
                  Origin state
                </label>
                <select
                  id="intel-origin"
                  value={intelOrigin}
                  onChange={(e) => setIntelOrigin(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                >
                  {STATE_NAMES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300" htmlFor="intel-dest">
                  Destination state
                </label>
                <select
                  id="intel-dest"
                  value={intelDest}
                  onChange={(e) => setIntelDest(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                >
                  {STATE_NAMES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300" htmlFor="intel-q">
                  Optional focus (weather, bridge, freight)
                </label>
                <input
                  id="intel-q"
                  type="text"
                  value={intelQuestion}
                  onChange={(e) => setIntelQuestion(e.target.value)}
                  placeholder="e.g. East-West Road status"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <button
                  type="submit"
                  disabled={intelLoading}
                  className="w-full inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2.5 text-sm font-semibold text-white dark:text-[#12263f] hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  {intelLoading ? 'Searching routes...' : 'Check Route Intel'}
                </button>
              </div>
            </div>

            {intelError && (
              <p role="alert" className="mt-4 text-sm font-semibold text-red-700 dark:text-red-400">
                {intelError}
              </p>
            )}

            {intelResult && (
              <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-700 space-y-4">
                <div className="text-sm font-semibold text-[#12263f] dark:text-[#f5a300]">
                  Corridor Briefing: {intelResult.origin} to {intelResult.destination}
                </div>
                <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {intelResult.summary}
                </div>
                {intelResult.sources.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                      Google Search Sources
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {intelResult.sources.map((src) => (
                        <li key={src.uri}>
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#12263f] dark:text-amber-300 hover:underline truncate max-w-full"
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Coverage Section: 774 LGAs */}
      <section id="coverage" className="py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#12263f] dark:text-white">
            Coverage: all 774 LGAs
          </h2>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Choose a state to verify every local government area we serve.
          </p>

          <div className="mt-4 max-w-xs">
            <label htmlFor="coverage-state" className="sr-only">State</label>
            <select
              id="coverage-state"
              value={coverageState}
              onChange={(e) => setCoverageState(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm font-medium"
            >
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <p className="mt-4 text-sm font-semibold text-[#12263f] dark:text-[#f5a300] tabular-nums">
            {coverageState}: {coverageLgas.length} local government areas
          </p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1.5 text-sm text-slate-700 dark:text-slate-300">
            {coverageLgas.map((lga) => (
              <div key={lga} className="flex items-center gap-2 py-0.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{lga}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="mt-auto bg-[#12263f] text-slate-300 py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div>
            <div className="mb-3.5">
              <BrandLogo logoData={logoData} className="h-10 w-auto" />
            </div>
            <h3 className="font-display text-2xl font-bold text-white">Gsglobal Logistics</h3>
            <p className="mt-1 text-sm">
              40 Ken Saro Wiwa Stadium Road, Port Harcourt, Rivers State, Nigeria
            </p>
            <p className="mt-2 text-sm">
              Phone:{' '}
              <a href="tel:+2349067662981" className="text-amber-300 hover:underline">
                +234 906 766 2981
              </a>
              {' · '}
              <a href="tel:+2348132217107" className="text-amber-300 hover:underline">
                +234 813 221 7107
              </a>
              <br />
              Email:{' '}
              <a href="mailto:info.gjoseph@gmail.com" className="text-amber-300 hover:underline">
                info.gjoseph@gmail.com
              </a>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <a href="#services" className="text-amber-300 hover:underline whitespace-nowrap">
              Services
            </a>
            <a href="#book" className="text-amber-300 hover:underline whitespace-nowrap">
              Book a delivery
            </a>
            <a href="#route-intel" className="text-amber-300 hover:underline whitespace-nowrap">
              Route Intel
            </a>
            <button
              type="button"
              onClick={onOpenStaff}
              className="text-amber-300 hover:underline whitespace-nowrap cursor-pointer"
            >
              Staff portal
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Thumb-Zone Navigation (<= 15% mobile height) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#13233a]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-4 h-14">
          <a
            href="#top"
            className="flex flex-col items-center justify-center min-h-[44px] text-[11px] font-semibold text-slate-700 dark:text-slate-200"
          >
            <Search className="h-4 w-4 mb-0.5" aria-hidden="true" />
            Track
          </a>
          <a
            href="#book"
            className="flex flex-col items-center justify-center min-h-[44px] text-[11px] font-semibold text-slate-700 dark:text-slate-200"
          >
            <PackageCheck className="h-4 w-4 mb-0.5" aria-hidden="true" />
            Book
          </a>
          <a
            href="#route-intel"
            className="flex flex-col items-center justify-center min-h-[44px] text-[11px] font-semibold text-slate-700 dark:text-slate-200"
          >
            <Compass className="h-4 w-4 mb-0.5" aria-hidden="true" />
            Routes
          </a>
          <button
            type="button"
            onClick={onOpenStaff}
            className="flex flex-col items-center justify-center min-h-[44px] text-[11px] font-semibold text-[#c9541d] dark:text-[#f5a300] cursor-pointer"
          >
            <Truck className="h-4 w-4 mb-0.5" aria-hidden="true" />
            Staff
          </button>
        </div>
      </nav>
    </div>
  );
};
