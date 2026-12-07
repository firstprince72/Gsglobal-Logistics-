import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  Truck,
  Upload,
  Printer,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { FLOW, SCAN_OPTIONS, STATE_NAMES } from '../data/nigeriaLgas';
import { CONFIG_MATRIX, getPublicPlatformConfig } from '../config/platformConfig';
import type {
  BookingRequest,
  Manifest,
  NotificationOverview,
  Shipment,
  StaffMember,
  StaffProfile,
  StaffRole,
} from '../types/logistics';
import { BookingForm, type BookingPayload } from './BookingForm';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface StaffPortalProps {
  logoData: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onBackPublic: () => void;
  onOpenWaybill: (shipment: Shipment) => void;
  onLogoUpdated: (nextLogo: string) => void;
  shipments: Shipment[];
  setShipments: React.Dispatch<React.SetStateAction<Shipment[]>>;
}

const DELIVERY_EXCEPTIONS = [
  'Access Denied',
  'Cnee Not In',
  'Cnee not In/Business Closed',
  'Business Closed/Holiday',
  'Business Closed/Due to Strike',
  'Cnee requested for future delivery',
  'Cnee not responding to calls/sms',
  'Cnee Traveled',
  'Cnee moved at the given address',
  'Cnee Not Known at Given Address',
  'Given Address Does not Exist',
  'Cnee Refused Delivery',
  'Cnee Refused to Sign',
  'Cnee Refused Delivery Due to wrong Package',
  'Cnee Not Ready for Delivery',
  'Held for Pickup',
  'Business Shutdown.',
  'Incorrect address',
  'Incomplete Address.',
  'Cnee Not Reachable.',
];

const ROLE_TABS: Record<StaffRole, string[]> = {
  staff: ['Overview', 'Analytics', 'Reports', 'Customer Requests', 'Scan', 'Proof of Delivery', 'Shipments', 'SMS & Webhooks'],
  manager: ['Overview', 'Analytics', 'Reports', 'Customer Requests', 'Scan', 'Proof of Delivery', 'Shipments', 'Ship manager', 'SMS & Webhooks'],
  admin: ['Overview', 'Analytics', 'Reports', 'Customer Requests', 'Scan', 'Proof of Delivery', 'Shipments', 'Ship manager', 'SMS & Webhooks', 'Users', 'Settings', 'Platform & CI/CD'],
};

export const StaffPortal: React.FC<StaffPortalProps> = ({
  logoData,
  isDark,
  onToggleTheme,
  onBackPublic,
  onOpenWaybill,
  onLogoUpdated,
  shipments,
  setShipments,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [tab, setTab] = useState('Overview');
  const [statusError, setStatusError] = useState('');

  // Customer Requests tab
  const [bookingRequests, setBookingRequests] = useState<BookingRequest[]>([]);
  const [selectedBookingForBilling, setSelectedBookingForBilling] = useState<BookingRequest | null>(null);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'pending' | 'billed'>('pending');
  const [bookingSearch, setBookingSearch] = useState('');

  // Proof of Delivery tab
  const [podSelectedId, setPodSelectedId] = useState('');
  const [podReceiverName, setPodReceiverName] = useState('');
  const [podNote, setPodNote] = useState('');
  const [podImage, setPodImage] = useState<string>('');
  const [podTime, setPodTime] = useState('');
  const [podBusy, setPodBusy] = useState(false);
  const [podMsg, setPodMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [podFilter, setPodFilter] = useState<'all' | 'pending' | 'recorded'>('all');
  const [podSearch, setPodSearch] = useState('');
  const podFileInputRef = useRef<HTMLInputElement>(null);

  const [showImportPodModal, setShowImportPodModal] = useState(false);
  const [importPodText, setImportPodText] = useState('');
  const [importPodMsg, setImportPodMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [importingPod, setImportingPod] = useState(false);

  const handleImportPodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportPodMsg(null);
    setImportingPod(true);
    const lines = importPodText.trim().split('\n').filter(Boolean);
    if (lines.length === 0) {
      setImportPodMsg({ text: 'Enter or paste records (waybillId, receivedBy, note).', ok: false });
      setImportingPod(false);
      return;
    }
    let successCount = 0;
    let failCount = 0;
    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      const waybillId = parts[0]?.toUpperCase();
      const receivedBy = parts[1] || 'Recipient';
      const podNote = parts[2] || 'Imported POD';
      if (!waybillId) continue;
      try {
        const updated = (await authFetch(`/api/shipments/${encodeURIComponent(waybillId)}/pod`, {
          method: 'PATCH',
          body: JSON.stringify({ receivedBy, podNote }),
        })) as Shipment;
        setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        successCount++;
      } catch {
        failCount++;
      }
    }
    setImportPodMsg({
      text: `Successfully imported ${successCount} POD record(s)${failCount > 0 ? `, ${failCount} failed` : ''}.`,
      ok: successCount > 0,
    });
    setImportingPod(false);
    if (successCount > 0) {
      setImportPodText('');
      void loadNotifications();
    }
  };

  // Scan tab
  const [scanStatus, setScanStatus] = useState(1);
  const [scanInput, setScanInput] = useState('');
  const [scanResult, setScanResult] = useState<{ text: string; ok: boolean; shipment?: Shipment } | null>(null);
  const scanBoxRef = useRef<HTMLInputElement>(null);

  // Shipments filter
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | number>('all');

  // Ship manager tab
  const [manifests, setManifests] = useState<Manifest[]>([]);
  const [vehicle, setVehicle] = useState('');
  const [driver, setDriver] = useState('');
  const [manifestDest, setManifestDest] = useState(STATE_NAMES[0]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [manifestMsg, setManifestMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // Users tab
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<StaffRole>('staff');
  const [userMsg, setUserMsg] = useState('');

  // SMS & Webhooks tab
  const [notifOverview, setNotifOverview] = useState<NotificationOverview | null>(null);
  const [resendWaybillId, setResendWaybillId] = useState('');
  const [notifMsg, setNotifMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [notifBusy, setNotifBusy] = useState(false);

  const platformConfig = useMemo(() => getPublicPlatformConfig(), []);

  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in first.');
      const token = await user.getIdToken();
      const headers = new Headers(options.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data;
    },
    [],
  );

  const loadBookingRequests = useCallback(async () => {
    try {
      const list = (await authFetch('/api/booking-requests')) as BookingRequest[];
      setBookingRequests(list);
    } catch {
      // Non-fatal if booking requests are unavailable
    }
  }, [authFetch]);

  const loadNotifications = useCallback(async () => {
    try {
      const overview = (await authFetch('/api/notifications')) as NotificationOverview;
      setNotifOverview(overview);
    } catch {
      // Non-fatal if notification overview is unavailable
    }
  }, [authFetch]);

  const loadDashboardData = useCallback(
    async (profile: StaffProfile) => {
      setStatusError('');
      try {
        const shipmentRows = (await authFetch('/api/shipments')) as Shipment[];
        setShipments(shipmentRows);

        await loadBookingRequests();

        if (profile.role === 'manager' || profile.role === 'admin') {
          const manifestRows = (await authFetch('/api/manifests')) as Manifest[];
          setManifests(manifestRows);
        }
        if (profile.role === 'admin') {
          const userRows = (await authFetch('/api/users')) as StaffMember[];
          setStaffList(userRows);
        }
        await loadNotifications();
      } catch (err: unknown) {
        setStatusError(err instanceof Error ? err.message : 'Failed to load operational data.');
      }
    },
    [authFetch, loadBookingRequests, loadNotifications, setShipments],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setAuthError('');
      if (!user) {
        setStaffProfile(null);
        return;
      }
      try {
        const profile = (await authFetch('/api/staff/me')) as StaffProfile;
        setStaffProfile(profile);
        await loadDashboardData(profile);
      } catch (err: unknown) {
        setStaffProfile(null);
        setAuthError(err instanceof Error ? err.message : 'Access denied.');
      }
    });
    return unsub;
  }, [authFetch, loadDashboardData]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleAuthProvider);
        return;
      }
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setStaffProfile(null);
    setShipments([]);
    setManifests([]);
    setStaffList([]);
  };

  const allowedTabs = staffProfile ? ROLE_TABS[staffProfile.role] : [];
  const activeTab = allowedTabs.includes(tab) ? tab : 'Overview';

  const recentScans = useMemo(() => {
    const events: { id: string; s: string; t: string; l: string }[] = [];
    shipments.forEach((w) => {
      w.ev.forEach((v) => events.push({ id: w.id, ...v }));
    });
    return events.slice(-12).reverse();
  }, [shipments]);

  const analyticsData = useMemo(() => {
    const daysMap = new Map<string, { date: string; shipments: number; revenue: number }>();
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      daysMap.set(key, { date: label, shipments: 0, revenue: 0 });
    }

    shipments.forEach((s) => {
      const dateStr = (s.created || new Date().toISOString()).slice(0, 10);
      if (daysMap.has(dateStr)) {
        const entry = daysMap.get(dateStr)!;
        entry.shipments += 1;
        entry.revenue += Number(s.fee || 2500);
      } else {
        const firstKey = Array.from(daysMap.keys())[0];
        if (firstKey && daysMap.has(firstKey)) {
          const entry = daysMap.get(firstKey)!;
          entry.shipments += 1;
          entry.revenue += Number(s.fee || 2500);
        }
      }
    });

    return Array.from(daysMap.values());
  }, [shipments]);

  const statusDistributionData = useMemo(() => {
    const COLORS = ['#12263f', '#3b82f6', '#f5a300', '#8b5cf6', '#ec4899', '#10b981', '#6366f1'];
    return FLOW.map((label, idx) => ({
      name: label,
      value: shipments.filter((s) => s.status === idx).length,
      color: COLORS[idx % COLORS.length],
    })).filter((item) => item.value > 0);
  }, [shipments]);

  const thirtyDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  }, []);

  const reportShipments = useMemo(() => {
    return shipments.filter((s) => {
      const createdDate = new Date(s.created || Date.now());
      return createdDate >= thirtyDaysAgo;
    });
  }, [shipments, thirtyDaysAgo]);

  const handleExportCsv = () => {
    const headers = ['Waybill ID', 'Date', 'Sender', 'Sender Phone', 'Origin', 'Receiver', 'Receiver Phone', 'Destination', 'Pieces', 'Weight (kg)', 'Fee (NGN)', 'Status', 'POD Status'];
    const rows = reportShipments.map((s) => [
      s.id,
      s.created || '',
      `"${(s.sender || '').replace(/"/g, '""')}"`,
      s.sphone || '',
      `"${(s.ol || '')}, ${(s.os || '')}"`,
      `"${(s.receiver || '').replace(/"/g, '""')}"`,
      s.rphone || '',
      `"${(s.dl || '')}, ${(s.ds || '')}"`,
      s.pieces || 1,
      s.kg || 1,
      s.fee || 2500,
      `"${FLOW[s.status] || 'Booked'}"`,
      s.pod || s.rby ? '"Recorded"' : '"Pending"',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Gsglobal_Logistics_30Day_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintReport = () => {
    window.print();
  };

  const getStatusIcon = (status: number) => {
    switch (status) {
      case 6:
        return <CheckCircle2 className="h-4 w-4 text-emerald-600 inline-block mr-1.5" aria-hidden="true" />;
      case 5:
        return <Truck className="h-4 w-4 text-amber-600 inline-block mr-1.5" aria-hidden="true" />;
      case 3:
      case 4:
        return <Truck className="h-4 w-4 text-blue-600 inline-block mr-1.5" aria-hidden="true" />;
      default:
        return <Clock className="h-4 w-4 text-slate-500 inline-block mr-1.5" aria-hidden="true" />;
    }
  };

  const [showQrScanner, setShowQrScanner] = useState(false);
  const [qrScannerTargetTab, setQrScannerTargetTab] = useState<'pod' | 'scan'>('pod');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [qrStream, setQrStream] = useState<MediaStream | null>(null);
  const [qrScanError, setQrScanError] = useState('');

  const startQrCamera = async (target: 'pod' | 'scan') => {
    setQrScannerTargetTab(target);
    setShowQrScanner(true);
    setQrScanError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setQrStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err: unknown) {
      setQrScanError(err instanceof Error ? err.message : 'Camera access denied or unavailable.');
    }
  };

  const stopQrCamera = () => {
    if (qrStream) {
      qrStream.getTracks().forEach((track) => track.stop());
      setQrStream(null);
    }
    setShowQrScanner(false);
  };

  const handleQrWaybillDetected = (waybillId: string) => {
    stopQrCamera();
    const found = shipments.find((s) => s.id.toUpperCase() === waybillId.toUpperCase());
    if (found) {
      if (qrScannerTargetTab === 'pod') {
        setTab('Proof of Delivery');
        selectShipmentForPod(found);
      } else {
        setTab('Scan');
        setScanInput(found.id);
      }
    } else {
      setStatusError(`Scanned waybill ${waybillId} not found in local records.`);
    }
  };

  const filteredShipments = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return shipments.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.id.toLowerCase().includes(q) ||
        w.receiver.toLowerCase().includes(q) ||
        w.sender.toLowerCase().includes(q) ||
        w.os.toLowerCase().includes(q) ||
        w.ds.toLowerCase().includes(q)
      );
    });
  }, [shipments, searchFilter, statusFilter]);

  const waitingForManifest = useMemo(
    () => shipments.filter((s) => s.status === 1 || s.status === 2),
    [shipments],
  );

  const pendingBookingsCount = useMemo(
    () => bookingRequests.filter((b) => b.status === 'pending').length,
    [bookingRequests],
  );

  const filteredBookingRequests = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookingRequests.filter((b) => {
      if (bookingFilter === 'pending' && b.status !== 'pending') return false;
      if (bookingFilter === 'billed' && b.status !== 'billed') return false;
      if (!q) return true;
      return (
        b.id.toLowerCase().includes(q) ||
        b.sender.toLowerCase().includes(q) ||
        b.sphone.toLowerCase().includes(q) ||
        b.receiver.toLowerCase().includes(q) ||
        b.rphone.toLowerCase().includes(q) ||
        (b.waybillId && b.waybillId.toLowerCase().includes(q))
      );
    });
  }, [bookingRequests, bookingFilter, bookingSearch]);

  const selectedPodShipment = useMemo(
    () => shipments.find((s) => s.id === podSelectedId) || null,
    [shipments, podSelectedId],
  );

  const filteredPodShipments = useMemo(() => {
    const q = podSearch.trim().toLowerCase();
    return shipments.filter((s) => {
      const hasPod = !!(s.pod || s.rby || s.podn);
      if (podFilter === 'pending' && hasPod) return false;
      if (podFilter === 'recorded' && !hasPod) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.receiver.toLowerCase().includes(q) ||
        s.sender.toLowerCase().includes(q) ||
        (s.rby && s.rby.toLowerCase().includes(q))
      );
    });
  }, [shipments, podFilter, podSearch]);

  const selectShipmentForPod = (shipment: Shipment) => {
    setPodSelectedId(shipment.id);
    setPodReceiverName(shipment.rby || shipment.receiver || '');
    setPodNote(shipment.podn || '');
    setPodImage(shipment.pod || '');
    setPodTime('');
    setPodMsg(null);
  };

  const handlePodImageFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        setPodImage(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSavePod = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!podSelectedId) return;
    setPodBusy(true);
    setPodMsg(null);
    try {
      const updated = (await authFetch(`/api/shipments/${encodeURIComponent(podSelectedId)}/pod`, {
        method: 'PATCH',
        body: JSON.stringify({
          podImage: podImage || null,
          receivedBy: podReceiverName.trim() || undefined,
          podNote: podNote.trim() || undefined,
          podTime: podTime || undefined,
        }),
      })) as Shipment;
      setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setPodMsg({ text: `Proof of delivery saved for ${updated.id}. Status updated to Delivered.`, ok: true });
      void loadNotifications();
    } catch (err: unknown) {
      setPodMsg({
        text: err instanceof Error ? err.message : 'Failed to save proof of delivery.',
        ok: false,
      });
    } finally {
      setPodBusy(false);
    }
  };

  const handleRemovePod = async () => {
    if (!podSelectedId) return;
    setPodBusy(true);
    setPodMsg(null);
    try {
      const updated = (await authFetch(`/api/shipments/${encodeURIComponent(podSelectedId)}/pod`, {
        method: 'PATCH',
        body: JSON.stringify({
          podImage: null,
          receivedBy: '',
          podNote: '',
        }),
      })) as Shipment;
      setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setPodImage('');
      setPodReceiverName('');
      setPodNote('');
      setPodMsg({ text: `Proof of delivery removed for ${updated.id}.`, ok: true });
    } catch (err: unknown) {
      setPodMsg({
        text: err instanceof Error ? err.message : 'Failed to clear POD.',
        ok: false,
      });
    } finally {
      setPodBusy(false);
    }
  };

  const handleStaffCreateWaybill = async (payload: BookingPayload) => {
    const created = (await authFetch('/api/staff/shipments', {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as Shipment;
    setShipments((prev) => [created, ...prev]);
    onOpenWaybill(created);
  };

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = scanInput.trim().toUpperCase();
    if (!id) return;
    setScanResult(null);
    try {
      const updated = (await authFetch(`/api/shipments/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: scanStatus, location: staffProfile?.name || 'Staff' }),
      })) as Shipment;
      setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setScanResult({
        text: `${updated.id}: ${FLOW[updated.status]}`,
        ok: true,
        shipment: updated,
      });
      setScanInput('');
      scanBoxRef.current?.focus();
      void loadNotifications();
    } catch (err: unknown) {
      setScanResult({
        text: err instanceof Error ? err.message : `No shipment ${id}`,
        ok: false,
      });
    }
  };

  const handleResendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = resendWaybillId.trim().toUpperCase();
    if (!id) return;
    setNotifMsg(null);
    setNotifBusy(true);
    try {
      const data = (await authFetch('/api/notifications/resend', {
        method: 'POST',
        body: JSON.stringify({ shipmentId: id }),
      })) as { ok: boolean; logs: NotificationOverview['logs'] };
      setNotifOverview((prev) => (prev ? { ...prev, logs: data.logs } : prev));
      setNotifMsg({ text: `SMS / webhook notification triggered for ${id}.`, ok: true });
      setResendWaybillId('');
    } catch (err: unknown) {
      setNotifMsg({
        text: err instanceof Error ? err.message : 'Failed to trigger notification.',
        ok: false,
      });
    } finally {
      setNotifBusy(false);
    }
  };

  const toggleTick = (id: string) => {
    setManifestMsg(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleTickMatchingState = () => {
    const matching = waitingForManifest.filter((w) => w.ds === manifestDest).map((w) => w.id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      matching.forEach((id) => next.add(id));
      return next;
    });
    setManifestMsg({
      text: matching.length
        ? `${matching.length} shipment(s) ticked for ${manifestDest}.`
        : `No waiting shipments match ${manifestDest}.`,
      ok: matching.length > 0,
    });
  };

  const handleCreateManifest = async () => {
    setManifestMsg(null);
    if (!vehicle.trim() || !driver.trim()) {
      setManifestMsg({ text: 'Enter the vehicle number and driver name first.', ok: false });
      return;
    }
    if (selectedIds.size === 0) {
      setManifestMsg({ text: 'Tick at least one shipment before adding the manifest.', ok: false });
      return;
    }
    try {
      const created = (await authFetch('/api/manifests', {
        method: 'POST',
        body: JSON.stringify({
          v: vehicle.trim(),
          d: driver.trim(),
          to: manifestDest,
          ids: Array.from(selectedIds),
        }),
      })) as Manifest;
      setManifests((prev) => [created, ...prev]);
      setVehicle('');
      setDriver('');
      setSelectedIds(new Set());
      setManifestMsg({ text: `Manifest ${created.id} created.`, ok: true });
    } catch (err: unknown) {
      setManifestMsg({
        text: err instanceof Error ? err.message : 'Failed to create manifest.',
        ok: false,
      });
    }
  };

  const handleManifestTransition = async (manifestId: string, nextSt: 'Dispatched' | 'Arrived') => {
    try {
      const updated = (await authFetch(`/api/manifests/${encodeURIComponent(manifestId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ st: nextSt }),
      })) as Manifest;
      setManifests((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      if (staffProfile) {
        const refreshed = (await authFetch('/api/shipments')) as Shipment[];
        setShipments(refreshed);
        void loadNotifications();
      }
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Failed to update trip.');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg('');
    if (!newUserName.trim() || !newUserEmail.trim()) {
      setUserMsg('Enter full name and Google email address.');
      return;
    }
    try {
      const created = (await authFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newUserName.trim(),
          email: newUserEmail.trim().toLowerCase(),
          role: newUserRole,
        }),
      })) as StaffMember;
      setStaffList((prev) => {
        const filtered = prev.filter((u) => u.emailKey !== created.emailKey);
        return [...filtered, created];
      });
      setNewUserName('');
      setNewUserEmail('');
      setUserMsg('Team member added.');
    } catch (err: unknown) {
      setUserMsg(err instanceof Error ? err.message : 'Failed to add user.');
    }
  };

  const handleChangeUserRole = async (emailKey: string, role: StaffRole) => {
    try {
      const updated = (await authFetch(`/api/users/${encodeURIComponent(emailKey)}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      })) as StaffMember;
      setStaffList((prev) => prev.map((u) => (u.emailKey === updated.emailKey ? updated : u)));
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleRemoveUser = async (emailKey: string) => {
    try {
      await authFetch(`/api/users/${encodeURIComponent(emailKey)}`, { method: 'DELETE' });
      setStaffList((prev) => prev.filter((u) => u.emailKey !== emailKey));
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Failed to remove user.');
    }
  };

  const handleLogoUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const scale = Math.min(1, 400 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        await authFetch('/api/settings/logo', {
          method: 'PUT',
          body: JSON.stringify({ data: dataUrl }),
        });
        onLogoUpdated(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = async () => {
    await authFetch('/api/settings/logo', {
      method: 'PUT',
      body: JSON.stringify({ data: '' }),
    });
    onLogoUpdated('');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#13233a]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackPublic}
            aria-label="Back to Gsglobal Logistics public site"
            className="flex items-center whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo logoData={logoData} className="h-10 w-auto" />
          </button>

          <div className="flex items-center gap-3">
            {staffProfile && (
              <span className="hidden sm:inline text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {staffProfile.name} · {staffProfile.role}
              </span>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <PWAInstallButton />
            {firebaseUser && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            )}
            <button
              type="button"
              onClick={onBackPublic}
              className="inline-flex min-h-[40px] items-center whitespace-nowrap shrink-0 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer"
            >
              Public site
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-8">
        {!authReady ? (
          <div className="mx-auto max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">Verifying staff session...</p>
          </div>
        ) : !staffProfile ? (
          <div className="mx-auto max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-7">
            <h1 className="font-display text-3xl font-bold text-[#12263f] dark:text-white">
              Staff operations login
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Sign in with your authorized Google account to access waybill scanning, manifests, and proof of delivery.
            </p>
            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2.5 text-sm font-semibold text-white dark:text-[#12263f] hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
            {authError && (
              <p role="alert" className="mt-4 text-sm font-semibold text-red-700 dark:text-red-400">
                {authError}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Role Tabs */}
            <div className="flex flex-wrap gap-2">
              {allowedTabs.map((t) => {
                const isCustomerReq = t === 'Customer Requests';
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTab(t);
                      setStatusError('');
                    }}
                    className={`inline-flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                      activeTab === t
                        ? 'border-[#12263f] bg-[#12263f] text-white dark:border-[#f5a300] dark:bg-[#f5a300] dark:text-[#12263f]'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13233a] text-[#12263f] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{t}</span>
                    {isCustomerReq && pendingBookingsCount > 0 && (
                      <span className="inline-flex items-center justify-center rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">
                        {pendingBookingsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {statusError && (
              <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">
                {statusError}
              </p>
            )}

            {/* OVERVIEW */}
            {activeTab === 'Overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                  {[
                    { label: 'Total shipments', count: shipments.length },
                    { label: 'Public requests', count: pendingBookingsCount, highlight: pendingBookingsCount > 0, onClick: () => setTab('Customer Requests') },
                    { label: 'New bookings', count: shipments.filter((s) => s.status === 0).length },
                    { label: 'At origin hub', count: shipments.filter((s) => s.status === 2).length },
                    { label: 'Outbound', count: shipments.filter((s) => s.status === 3).length },
                    { label: 'At dest hub', count: shipments.filter((s) => s.status === 4).length },
                    { label: 'Out for delivery', count: shipments.filter((s) => s.status === 5).length },
                    { label: 'Delivered', count: shipments.filter((s) => s.status === 6).length },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      onClick={'onClick' in stat && stat.onClick ? stat.onClick : undefined}
                      className={`rounded-xl border p-4 ${
                        'onClick' in stat && stat.onClick ? 'cursor-pointer hover:border-amber-400 transition-colors ' : ''
                      } ${
                        'highlight' in stat && stat.highlight
                          ? 'border-amber-400 bg-amber-50/50 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a]'
                      }`}
                    >
                      <div className="font-display text-4xl font-bold tabular-nums text-[#12263f] dark:text-white">
                        {stat.count}
                      </div>
                      <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h2 className="font-display text-2xl font-bold mb-4">Create a waybill</h2>
                  <BookingForm
                    submitLabel="Generate waybill"
                    mode="staff"
                    onSubmit={handleStaffCreateWaybill}
                  />
                </div>
              </div>
            )}

            {/* ANALYTICS */}
            {activeTab === 'Analytics' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h2 className="font-display text-2xl font-bold mb-1">Operational Analytics &amp; Trends</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                    Visualizing daily shipment volumes, status distributions, and revenue trends over the last 30 days.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total 30-Day Shipments</div>
                      <div className="mt-1 font-display text-3xl font-bold tabular-nums text-[#12263f] dark:text-white">
                        {shipments.length}
                      </div>
                      <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">↑ Active logistics flow</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total 30-Day Revenue</div>
                      <div className="mt-1 font-display text-3xl font-bold tabular-nums text-[#12263f] dark:text-white">
                        ₦{shipments.reduce((acc, s) => acc + Number(s.fee || 2500), 0).toLocaleString('en-NG')}
                      </div>
                      <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">₦ calculated from waybill fees</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Delivery Success Rate</div>
                      <div className="mt-1 font-display text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {shipments.length > 0 ? Math.round((shipments.filter(s => s.status === 6).length / shipments.length) * 100) : 0}%
                      </div>
                      <div className="mt-1 text-xs text-slate-500">Delivered vs total waybills</div>
                    </div>
                  </div>

                  {/* Chart 1: Daily Shipment Volumes (Last 30 Days) */}
                  <div className="mb-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1522] p-4 sm:p-6">
                    <h3 className="font-display text-lg font-bold mb-4 text-[#12263f] dark:text-white">
                      Daily Shipment Volumes (Last 30 Days)
                    </h3>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analyticsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#12263f', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                          />
                          <Bar dataKey="shipments" name="Shipments" fill="#f5a300" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart 2: Revenue Trends (Last 30 Days) */}
                  <div className="mb-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1522] p-4 sm:p-6">
                    <h3 className="font-display text-lg font-bold mb-4 text-[#12263f] dark:text-white">
                      Revenue Trends (Last 30 Days - ₦ NGN)
                    </h3>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={analyticsData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(val) => `₦${val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val}`} />
                          <Tooltip
                            formatter={(value: unknown) => [`₦${Number(value || 0).toLocaleString('en-NG')}`, 'Revenue']}
                            contentStyle={{ backgroundColor: '#12263f', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                          />
                          <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#10b981" fill="#10b981" fillOpacity={0.2} strokeWidth={2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart 3: Status Distribution */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1522] p-4 sm:p-6">
                    <h3 className="font-display text-lg font-bold mb-4 text-[#12263f] dark:text-white">
                      Shipment Status Distributions
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={statusDistributionData} layout="vertical" margin={{ top: 5, right: 30, left: 60, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                            <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={100} />
                            <Tooltip
                              contentStyle={{ backgroundColor: '#12263f', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                            />
                            <Bar dataKey="value" name="Count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Milestone Summary</div>
                        {statusDistributionData.map((item) => (
                          <div key={item.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800">
                            <span className="font-medium text-slate-700 dark:text-slate-300">{item.name}</span>
                            <span className="font-mono-tabular font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{item.value} waybills</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* REPORTS */}
            {activeTab === 'Reports' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div>
                      <h2 className="font-display text-2xl font-bold mb-1">30-Day Management Reports</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Export shipment data for the last 30 days into a CSV file for management review, auditing, and printing.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] hover:opacity-95 cursor-pointer"
                      >
                        <Upload className="h-4 w-4" />
                        Download CSV Report ({reportShipments.length} records)
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintReport}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Printer className="h-4 w-4" />
                        Print Report
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Period</div>
                      <div className="mt-1 font-display text-lg font-bold text-[#12263f] dark:text-white">Last 30 Days</div>
                      <div className="mt-1 text-xs text-slate-500">Auto-filtered by date</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Shipments</div>
                      <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#12263f] dark:text-white">
                        {reportShipments.length}
                      </div>
                      <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">Included in report</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Revenue</div>
                      <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#12263f] dark:text-white">
                        ₦{reportShipments.reduce((acc, s) => acc + Number(s.fee || 2500), 0).toLocaleString('en-NG')}
                      </div>
                      <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">Sum of waybill fees</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1d30] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Delivered Count</div>
                      <div className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {reportShipments.filter((s) => s.status === 6).length}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">Successfully completed</div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                          <th className="py-2.5 pr-3 font-semibold">Waybill</th>
                          <th className="py-2.5 pr-3 font-semibold">Date</th>
                          <th className="py-2.5 pr-3 font-semibold">Sender</th>
                          <th className="py-2.5 pr-3 font-semibold">Receiver</th>
                          <th className="py-2.5 pr-3 font-semibold">Route</th>
                          <th className="py-2.5 pr-3 font-semibold">Fee (₦)</th>
                          <th className="py-2.5 pr-3 font-semibold">Status</th>
                          <th className="py-2.5 text-right font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {reportShipments.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-slate-500">
                              No shipments recorded in the last 30 days.
                            </td>
                          </tr>
                        ) : (
                          reportShipments.map((w) => (
                            <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 text-xs">
                              <td className="py-3 pr-3 font-mono-tabular font-semibold text-slate-900 dark:text-white">{w.id}</td>
                              <td className="py-3 pr-3 text-slate-500">{w.created || 'Recent'}</td>
                              <td className="py-3 pr-3 font-medium">{w.sender}</td>
                              <td className="py-3 pr-3 font-medium">{w.receiver}</td>
                              <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                                {w.ol}, {w.os} → {w.dl}, {w.ds}
                              </td>
                              <td className="py-3 pr-3 tabular-nums font-mono-tabular">
                                ₦{Number(w.fee || 2500).toLocaleString('en-NG')}
                              </td>
                              <td className="py-3 pr-3">
                                <span className="inline-flex items-center font-medium">
                                  {getStatusIcon(w.status)}
                                  {FLOW[w.status] || 'Booked'}
                                </span>
                              </td>
                              <td className="py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onOpenWaybill(w)}
                                  className="min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  View waybill
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* CUSTOMER REQUESTS */}
            {activeTab === 'Customer Requests' && (
              <div className="space-y-6">
                {selectedBookingForBilling ? (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 p-5 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200 dark:border-amber-800/60 pb-4 mb-5">
                      <div>
                        <span className="inline-block rounded-full bg-amber-100 dark:bg-amber-900/60 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
                          Admin Billing Review
                        </span>
                        <h2 className="mt-1 font-display text-2xl font-bold text-[#12263f] dark:text-white">
                          Bill Delivery Request: {selectedBookingForBilling.id}
                        </h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          Sender and recipient details have been pre-filled from the customer&apos;s request. Complete the shipment classification, pricing charges, and surcharges to bill the customer and generate the official waybill.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedBookingForBilling(null)}
                        className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13233a] px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Cancel billing
                      </button>
                    </div>

                    {/* Customer request summary box */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1d30] p-4 mb-6 text-sm">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Sender (Pickup)</div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-1">{selectedBookingForBilling.sender}</div>
                        <div className="text-slate-600 dark:text-slate-400 font-mono-tabular text-xs">{selectedBookingForBilling.sphone}</div>
                        <div className="text-slate-600 dark:text-slate-300 text-xs mt-1">
                          Origin: {selectedBookingForBilling.originLga}, {selectedBookingForBilling.originState}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Recipient (Delivery)</div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-1">{selectedBookingForBilling.receiver}</div>
                        <div className="text-slate-600 dark:text-slate-400 font-mono-tabular text-xs">{selectedBookingForBilling.rphone}</div>
                        <div className="text-slate-600 dark:text-slate-300 text-xs mt-1">
                          {selectedBookingForBilling.address}, {selectedBookingForBilling.receiverCity}, {selectedBookingForBilling.destState}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Consignment Info</div>
                        <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                          {selectedBookingForBilling.pieces} pc(s) · {selectedBookingForBilling.packaging}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          Est. Weight: <strong>{selectedBookingForBilling.estimatedKg} kg</strong>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          Item: <em>{selectedBookingForBilling.item || 'General merchandise'}</em>
                        </div>
                        {selectedBookingForBilling.notes && (
                          <div className="text-xs text-amber-700 dark:text-amber-300 mt-1 bg-amber-50 dark:bg-amber-950/40 p-1.5 rounded">
                            Note: {selectedBookingForBilling.notes}
                          </div>
                        )}
                      </div>
                    </div>

                    <BookingForm
                      mode="staff"
                      submitLabel="Bill Customer & Generate Official Waybill"
                      bookingRequestId={selectedBookingForBilling.id}
                      initialValues={{
                        sender: selectedBookingForBilling.sender,
                        sphone: selectedBookingForBilling.sphone,
                        os: selectedBookingForBilling.originState,
                        ol: selectedBookingForBilling.originLga,
                        receiver: selectedBookingForBilling.receiver,
                        rphone: selectedBookingForBilling.rphone,
                        receiverEmail: selectedBookingForBilling.receiverEmail,
                        addr: selectedBookingForBilling.address,
                        receiverCity: selectedBookingForBilling.receiverCity,
                        ds: selectedBookingForBilling.destState,
                        dl: selectedBookingForBilling.destLga,
                        pieces: selectedBookingForBilling.pieces,
                        packaging: selectedBookingForBilling.packaging,
                        item: selectedBookingForBilling.item,
                        kg: selectedBookingForBilling.estimatedKg,
                      }}
                      onCancel={() => setSelectedBookingForBilling(null)}
                      onSubmit={async (payload) => {
                        await handleStaffCreateWaybill(payload);
                        setSelectedBookingForBilling(null);
                        await loadBookingRequests();
                      }}
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                      <div>
                        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                          <Inbox className="h-6 w-6 text-[#12263f] dark:text-[#f5a300]" />
                          Visitor Delivery Bookings
                        </h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          Deliveries submitted by customers on the public site. Review sender &amp; recipient details, bill the customer, and generate their official waybill.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadBookingRequests()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Refresh requests
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 mb-4">
                      <input
                        type="text"
                        value={bookingSearch}
                        onChange={(e) => setBookingSearch(e.target.value)}
                        placeholder="Search request ID, sender, receiver, phone..."
                        className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3.5 py-1.5 text-sm"
                      />
                      <div className="flex gap-1.5">
                        {(['all', 'pending', 'billed'] as const).map((filter) => (
                          <button
                            key={filter}
                            type="button"
                            onClick={() => setBookingFilter(filter)}
                            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer border ${
                              bookingFilter === filter
                                ? 'border-[#12263f] bg-[#12263f] text-white dark:border-[#f5a300] dark:bg-[#f5a300] dark:text-[#12263f]'
                                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {filter === 'all' ? 'All requests' : filter === 'pending' ? 'Pending billing' : 'Billed'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                            <th className="py-2.5 pr-3 font-semibold">Request Ref</th>
                            <th className="py-2.5 pr-3 font-semibold">Sender (Pickup)</th>
                            <th className="py-2.5 pr-3 font-semibold">Recipient (Delivery)</th>
                            <th className="py-2.5 pr-3 font-semibold">Consignment</th>
                            <th className="py-2.5 pr-3 font-semibold">Status</th>
                            <th className="py-2.5 text-right font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredBookingRequests.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-500">
                                {bookingRequests.length === 0
                                  ? 'No customer booking requests received yet. When visitors submit via "Book a delivery" on the public site, they will appear here.'
                                  : 'No booking requests match the current search/filter.'}
                              </td>
                            </tr>
                          ) : (
                            filteredBookingRequests.map((req) => (
                              <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                                <td className="py-3 pr-3 font-mono-tabular font-semibold text-xs whitespace-nowrap">
                                  <div>{req.id}</div>
                                  <div className="text-[11px] text-slate-500 font-sans">{req.createdLabel || req.createdAt?.slice(0, 10)}</div>
                                </td>
                                <td className="py-3 pr-3 text-xs">
                                  <div className="font-semibold text-slate-900 dark:text-white">{req.sender}</div>
                                  <div className="font-mono-tabular text-slate-500">{req.sphone}</div>
                                  <div className="text-slate-500">{req.originLga}, {req.originState}</div>
                                </td>
                                <td className="py-3 pr-3 text-xs">
                                  <div className="font-semibold text-slate-900 dark:text-white">{req.receiver}</div>
                                  <div className="font-mono-tabular text-slate-500">{req.rphone}</div>
                                  <div className="text-slate-500 max-w-[200px] truncate" title={req.address}>
                                    {req.address}, {req.receiverCity}, {req.destState}
                                  </div>
                                </td>
                                <td className="py-3 pr-3 text-xs">
                                  <div className="font-medium text-slate-800 dark:text-slate-200">
                                    {req.pieces} pc · {req.packaging} · {req.estimatedKg} kg
                                  </div>
                                  <div className="text-slate-500 truncate max-w-[160px]" title={req.item}>
                                    {req.item}
                                  </div>
                                  {req.notes && (
                                    <div className="text-[11px] text-amber-700 dark:text-amber-400 italic truncate max-w-[160px]">
                                      &quot;{req.notes}&quot;
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 pr-3 text-xs">
                                  {req.status === 'billed' ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 font-semibold text-emerald-800 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Billed
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                                      <Clock className="h-3 w-3" />
                                      Pending billing
                                    </span>
                                  )}
                                  {req.waybillId && (
                                    <div className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                                      WB: {req.waybillId}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 text-right">
                                  {req.status === 'pending' ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedBookingForBilling(req)}
                                      className="min-h-[36px] whitespace-nowrap rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-3.5 py-1 text-xs font-semibold text-white dark:text-[#12263f] cursor-pointer"
                                    >
                                      Review &amp; Bill
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const found = shipments.find((s) => s.id === req.waybillId);
                                        if (found) onOpenWaybill(found);
                                        else setStatusError(`Shipment ${req.waybillId} not found in local list.`);
                                      }}
                                      className="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                      View waybill
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SCAN */}
            {activeTab === 'Scan' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h2 className="font-display text-2xl font-bold">Scan waybill</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Select the milestone, click the barcode box, scan with a handheld scanner or type the waybill number and press Enter.
                  </p>
                  <form onSubmit={handleScanSubmit} className="mt-4 flex flex-col sm:flex-row gap-3">
                    <select
                      value={scanStatus}
                      onChange={(e) => setScanStatus(Number(e.target.value))}
                      aria-label="Scan milestone"
                      className="min-h-[44px] sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                    >
                      {SCAN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      ref={scanBoxRef}
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder="Waybill number (e.g. E31401135221)"
                      autoComplete="off"
                      className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3.5 py-2 text-sm font-mono-tabular"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-5 py-2 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer"
                      >
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        Record scan
                      </button>
                      <button
                        type="button"
                        onClick={() => startQrCamera('scan')}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-4 py-2 text-sm font-semibold cursor-pointer"
                      >
                        <QrCode className="h-4 w-4" />
                        Scan QR
                      </button>
                    </div>
                  </form>

                  {scanResult && (
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-semibold">
                      <span className={scanResult.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                        {scanResult.text}
                      </span>
                      {scanResult.shipment && (
                        <button
                          type="button"
                          onClick={() => onOpenWaybill(scanResult.shipment!)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          View waybill
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h3 className="font-display text-2xl font-bold mb-3">Recent scans</h3>
                  {recentScans.length === 0 ? (
                    <p className="text-sm text-slate-500">No scans recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {recentScans.map((ev, i) => (
                        <li key={i} className="py-2.5 text-sm">
                          <span className="font-mono-tabular font-semibold">{ev.id}</span> · {ev.s}
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {ev.t}
                            {ev.l ? ` · ${ev.l}` : ''}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* PROOF OF DELIVERY */}
            {activeTab === 'Proof of Delivery' && (
              <div className="space-y-6">
                {/* Top POD Banner & Quick Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-4">
                    <div className="font-display text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {shipments.filter((s) => s.status === 6).length}
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Delivered Shipments
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-4">
                    <div className="font-display text-3xl font-bold tabular-nums text-[#12263f] dark:text-white">
                      {shipments.filter((s) => !!(s.pod || s.rby || s.podn)).length}
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Recorded POD Sign-offs
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-4">
                    <div className="font-display text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                      {shipments.filter((s) => s.status >= 4 && s.status < 6 && !(s.pod || s.rby)).length}
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Awaiting Final Sign-off
                    </div>
                  </div>
                </div>

                {/* POD Recording & Edit Panel */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
                    <div>
                      <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                        <Camera className="h-6 w-6 text-[#12263f] dark:text-[#f5a300]" />
                        Record / Manage Proof of Delivery (POD)
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        Dedicated operational center to capture recipient signatures, delivery photos, and official delivery sign-off without interrupting waybill generation.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startQrCamera('pod')}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-xs font-semibold text-white dark:text-[#12263f] cursor-pointer"
                      >
                        <QrCode className="h-4 w-4" />
                        Scan Waybill QR / Barcode
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowImportPodModal((prev) => !prev)}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Upload className="h-4 w-4" />
                        {showImportPodModal ? 'Hide Import POD' : 'Import POD'}
                      </button>
                    </div>
                  </div>

                  {showImportPodModal && (
                    <div className="mb-6 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 p-4">
                      <h3 className="font-display text-lg font-bold mb-1">Bulk Import POD Records</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
                        Paste comma-separated lines in format: <code className="font-mono-tabular">WAYBILL_ID, Received By Name, Delivery Note</code> (one per line).
                      </p>
                      <form onSubmit={handleImportPodSubmit} className="space-y-3">
                        <textarea
                          rows={4}
                          value={importPodText}
                          onChange={(e) => setImportPodText(e.target.value)}
                          placeholder="E31401135221, John Doe, Delivered at front desk&#10;E31401135222, Jane Smith, Received personally"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] p-3 text-xs font-mono-tabular"
                        />
                        {importPodMsg && (
                          <p className={`text-xs font-semibold ${importPodMsg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                            {importPodMsg.text}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={importingPod}
                            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-1.5 text-xs font-semibold text-white dark:text-[#12263f] disabled:opacity-60 cursor-pointer"
                          >
                            {importingPod ? 'Importing...' : 'Import POD Records'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowImportPodModal(false)}
                            className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Form: Select & Fill POD */}
                    <div className="lg:col-span-7 space-y-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1" htmlFor="pod-wb-sel">
                          Select Shipment / Waybill
                        </label>
                        <div className="flex gap-2">
                          <select
                            id="pod-wb-sel"
                            value={podSelectedId}
                            onChange={(e) => {
                              const id = e.target.value;
                              const found = shipments.find((s) => s.id === id);
                              if (found) selectShipmentForPod(found);
                              else {
                                setPodSelectedId('');
                                setPodReceiverName('');
                                setPodNote('');
                                setPodImage('');
                              }
                            }}
                            className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm font-mono-tabular"
                          >
                            <option value="">-- Choose waybill to record or view POD --</option>
                            {shipments.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.id} · {s.receiver} ({FLOW[s.status] || 'Booked'}) {s.pod || s.rby ? '✓ POD' : ''}
                              </option>
                            ))}
                          </select>
                          {selectedPodShipment && (
                            <button
                              type="button"
                              onClick={() => onOpenWaybill(selectedPodShipment)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              title="View printable waybill sheet"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View Waybill
                            </button>
                          )}
                        </div>
                      </div>

                      {selectedPodShipment ? (
                        <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#0b1522] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
                            <div>
                              <span className="font-semibold text-slate-500">Waybill:</span>{' '}
                              <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">{selectedPodShipment.id}</span>
                            </div>
                            <div>
                              <span className="font-semibold text-slate-500">Status:</span>{' '}
                              <span className="font-semibold text-[#c9541d] dark:text-[#f5a300]">{FLOW[selectedPodShipment.status]}</span>
                            </div>
                            <div>
                              <span className="font-semibold text-slate-500">Destination:</span>{' '}
                              <span>{selectedPodShipment.dl}, {selectedPodShipment.ds}</span>
                            </div>
                          </div>

                          <form onSubmit={handleSavePod} className="space-y-4">
                            <div>
                              <label className="block text-xs font-semibold mb-1" htmlFor="pod-rby">
                                Received By (Recipient or Agent Name) *
                              </label>
                              <input
                                id="pod-rby"
                                type="text"
                                required
                                value={podReceiverName}
                                onChange={(e) => setPodReceiverName(e.target.value)}
                                placeholder="Full name of person who received the package"
                                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3.5 py-2 text-sm"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold mb-1" htmlFor="pod-time-input">
                                Delivery Date &amp; Time
                              </label>
                              <input
                                id="pod-time-input"
                                type="datetime-local"
                                value={podTime}
                                onChange={(e) => setPodTime(e.target.value)}
                                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3.5 py-2 text-sm font-mono-tabular"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold mb-1" htmlFor="pod-dex-select">
                                Add Dexes / Exception (Delivery Exception)
                              </label>
                              <select
                                id="pod-dex-select"
                                onChange={(e) => {
                                  const dex = e.target.value;
                                  if (!dex) return;
                                  setPodNote((prev) => (prev ? `${prev} | [Dex: ${dex}]` : `[Dex: ${dex}]`));
                                }}
                                className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                              >
                                <option value="">-- Select delivery exception (Dex) --</option>
                                {DELIVERY_EXCEPTIONS.map((dex) => (
                                  <option key={dex} value={dex}>
                                    {dex}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold mb-1" htmlFor="pod-notes">
                                Delivery Note / Remarks
                              </label>
                              <textarea
                                id="pod-notes"
                                rows={2}
                                value={podNote}
                                onChange={(e) => setPodNote(e.target.value)}
                                placeholder="e.g. Delivered in good condition at reception. ID verified."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3.5 py-2 text-sm"
                              />
                            </div>

                            {/* POD Photo Upload & Preview */}
                            <div>
                              <label className="block text-xs font-semibold mb-1">
                                Proof of Delivery Photo / Signed Waybill Copy
                              </label>
                              <div className="flex flex-wrap items-center gap-3">
                                <input
                                  ref={podFileInputRef}
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  className="hidden"
                                  onChange={(e) => {
                                    handlePodImageFile(e.target.files?.[0]);
                                    e.target.value = '';
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => podFileInputRef.current?.click()}
                                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Camera className="h-4 w-4" />
                                  Take photo / Upload image
                                </button>
                                {podImage && (
                                  <button
                                    type="button"
                                    onClick={() => setPodImage('')}
                                    className="min-h-[40px] rounded-lg border border-red-300 text-red-600 dark:text-red-400 px-3 py-2 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                  >
                                    Remove image
                                  </button>
                                )}
                              </div>

                              {podImage && (
                                <div className="mt-3">
                                  <div className="text-xs text-slate-500 mb-1">POD Image Preview:</div>
                                  <div className="relative inline-block rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 max-w-xs shadow-sm">
                                    <img
                                      src={podImage}
                                      alt="Proof of Delivery preview"
                                      className="max-h-48 w-auto object-contain bg-slate-100 dark:bg-slate-900"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>

                            {podMsg && (
                              <p
                                className={`text-sm font-semibold ${
                                  podMsg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                                }`}
                              >
                                {podMsg.text}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-3 pt-2">
                              <button
                                type="submit"
                                disabled={podBusy}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                              >
                                <Check className="h-4 w-4" />
                                {podBusy ? 'Saving...' : 'Save & Confirm Delivery'}
                              </button>
                              {(selectedPodShipment.pod || selectedPodShipment.rby) && (
                                <button
                                  type="button"
                                  disabled={podBusy}
                                  onClick={handleRemovePod}
                                  className="min-h-[44px] rounded-lg border border-red-400 text-red-700 dark:text-red-400 px-4 py-2 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                >
                                  Clear POD record
                                </button>
                              )}
                            </div>
                          </form>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-slate-500 text-sm">
                          <Camera className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                          Select a shipment from the dropdown or click on any package in the directory to record or view proof of delivery.
                        </div>
                      )}
                    </div>

                    {/* Right Section: Filterable Shipment List for POD */}
                    <div className="lg:col-span-5 space-y-3">
                      <div className="flex flex-col gap-2">
                        <h3 className="font-display text-lg font-bold">Shipments Directory</h3>
                        <input
                          type="text"
                          value={podSearch}
                          onChange={(e) => setPodSearch(e.target.value)}
                          placeholder="Filter waybill, receiver..."
                          className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-1.5 text-xs"
                        />
                        <div className="flex gap-1">
                          {(['all', 'pending', 'recorded'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setPodFilter(mode)}
                              className={`min-h-[32px] px-2.5 py-1 rounded text-xs font-semibold capitalize cursor-pointer border ${
                                podFilter === mode
                                  ? 'border-[#12263f] bg-[#12263f] text-white dark:border-[#f5a300] dark:bg-[#f5a300] dark:text-[#12263f]'
                                  : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {mode === 'all' ? 'All' : mode === 'pending' ? 'Needs POD' : 'Has POD'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="max-h-[500px] overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredPodShipments.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-500">No shipments found.</p>
                        ) : (
                          filteredPodShipments.map((s) => {
                            const hasPod = !!(s.pod || s.rby || s.podn);
                            const isSelected = s.id === podSelectedId;
                            return (
                              <div
                                key={s.id}
                                onClick={() => selectShipmentForPod(s)}
                                className={`pt-2 p-2.5 rounded-lg border transition-all cursor-pointer ${
                                  isSelected
                                    ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20'
                                    : 'border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-xs">
                                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">{s.id}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      hasPod
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    {hasPod ? 'POD Recorded' : FLOW[s.status]}
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 flex justify-between">
                                  <span className="truncate max-w-[180px]">{s.receiver}</span>
                                  <span className="text-slate-500 font-mono-tabular">{s.ds}</span>
                                </div>
                                {hasPod && s.rby && (
                                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                                    Received by: {s.rby}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SHIPMENTS */}
            {activeTab === 'Shipments' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <h2 className="font-display text-2xl font-bold">All shipments</h2>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Search waybill, receiver, state..."
                      className="min-h-[40px] w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-1.5 text-sm"
                    />
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                      aria-label="Filter by status"
                      className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-1.5 text-sm"
                    >
                      <option value="all">All statuses</option>
                      {FLOW.map((label, idx) => (
                        <option key={label} value={idx}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-3 font-semibold">Waybill</th>
                        <th className="py-2.5 pr-3 font-semibold">Receiver</th>
                        <th className="py-2.5 pr-3 font-semibold">Route</th>
                        <th className="py-2.5 pr-3 font-semibold">Pieces / Kg</th>
                        <th className="py-2.5 pr-3 font-semibold">Fee</th>
                        <th className="py-2.5 pr-3 font-semibold">Status</th>
                        <th className="py-2.5 pr-3 font-semibold">POD</th>
                        <th className="py-2.5 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredShipments.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            No shipments match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredShipments.map((w) => {
                          const hasPod = !!(w.pod || w.rby || w.podn);
                          return (
                            <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="py-3 pr-3 font-mono-tabular font-semibold">{w.id}</td>
                              <td className="py-3 pr-3">{w.receiver}</td>
                              <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                                {w.ol}, {w.os} to {w.dl}, {w.ds}
                              </td>
                              <td className="py-3 pr-3 tabular-nums text-slate-600 dark:text-slate-300">
                                {w.pieces || 1} pc · {w.kg} kg
                              </td>
                              <td className="py-3 pr-3 tabular-nums">
                                ₦{Number(w.fee || 0).toLocaleString('en-NG')}
                              </td>
                              <td className="py-3 pr-3">
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  {w.status === 6 ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                                  )}
                                  {FLOW[w.status] ?? FLOW[0]}
                                </span>
                              </td>
                              <td className="py-3 pr-3 text-xs font-medium">
                                {hasPod ? (
                                  <span className="text-emerald-700 dark:text-emerald-400">Recorded</span>
                                ) : (
                                  <span className="text-slate-400">Pending</span>
                                )}
                              </td>
                              <td className="py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onOpenWaybill(w)}
                                  className="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  View waybill
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SHIP MANAGER */}
            {activeTab === 'Ship manager' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h2 className="font-display text-2xl font-bold">Outbound: build a manifest</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    1. Enter vehicle number, driver name, and destination state. 2. Select waiting shipments, then create the manifest.
                  </p>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="mf-veh">
                        Vehicle number / plate
                      </label>
                      <input
                        id="mf-veh"
                        type="text"
                        value={vehicle}
                        onChange={(e) => setVehicle(e.target.value)}
                        placeholder="PHC-402-AA"
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="mf-drv">
                        Driver name
                      </label>
                      <input
                        id="mf-drv"
                        type="text"
                        value={driver}
                        onChange={(e) => setDriver(e.target.value)}
                        placeholder="Driver full name"
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="mf-dest">
                        Destination hub (state)
                      </label>
                      <select
                        id="mf-dest"
                        value={manifestDest}
                        onChange={(e) => setManifestDest(e.target.value)}
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        {STATE_NAMES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <strong className="text-sm tabular-nums">
                      Select shipments ({selectedIds.size} selected)
                    </strong>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleTickMatchingState}
                        className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Tick matching state
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set(waitingForManifest.map((w) => w.id)))}
                        className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Tick all
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set())}
                        className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Select</th>
                          <th className="py-2 pr-3 font-semibold">Waybill</th>
                          <th className="py-2 pr-3 font-semibold">Receiver</th>
                          <th className="py-2 pr-3 font-semibold">Route</th>
                          <th className="py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {waitingForManifest.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-slate-500">
                              No shipments are waiting. Scan packages in as picked up or at origin hub first.
                            </td>
                          </tr>
                        ) : (
                          waitingForManifest.map((w) => {
                            const isChecked = selectedIds.has(w.id);
                            return (
                              <tr key={w.id}>
                                <td className="py-2.5 pr-3">
                                  <button
                                    type="button"
                                    aria-pressed={isChecked}
                                    onClick={() => toggleTick(w.id)}
                                    className={`min-h-[36px] min-w-[96px] rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                                      isChecked
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-700'
                                    }`}
                                  >
                                    {isChecked ? '✓ Selected' : 'Tick'}
                                  </button>
                                </td>
                                <td className="py-2.5 pr-3 font-mono-tabular font-semibold">{w.id}</td>
                                <td className="py-2.5 pr-3">{w.receiver}</td>
                                <td className="py-2.5 pr-3">
                                  {w.ol}, {w.os} to {w.dl}, {w.ds}
                                </td>
                                <td className="py-2.5">{FLOW[w.status]}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {manifestMsg && (
                    <p className={`mt-3 text-sm font-semibold ${manifestMsg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {manifestMsg.text}
                    </p>
                  )}

                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={handleCreateManifest}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer"
                    >
                      <Truck className="h-4 w-4" aria-hidden="true" />
                      Create manifest
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h3 className="font-display text-2xl font-bold mb-3">Trips</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Trip</th>
                          <th className="py-2 pr-3 font-semibold">Vehicle / Driver</th>
                          <th className="py-2 pr-3 font-semibold">To</th>
                          <th className="py-2 pr-3 font-semibold">Parcels</th>
                          <th className="py-2 pr-3 font-semibold">Status</th>
                          <th className="py-2 text-right font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {manifests.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-slate-500">
                              No trips yet.
                            </td>
                          </tr>
                        ) : (
                          manifests.map((f) => (
                            <tr key={f.id}>
                              <td className="py-2.5 pr-3 font-mono-tabular font-semibold">{f.id}</td>
                              <td className="py-2.5 pr-3">{f.v} / {f.d}</td>
                              <td className="py-2.5 pr-3">{f.to}</td>
                              <td className="py-2.5 pr-3 tabular-nums">{f.ids.length}</td>
                              <td className="py-2.5 pr-3 font-medium">{f.st}</td>
                              <td className="py-2.5 text-right">
                                {f.st === 'Open' && (
                                  <button
                                    type="button"
                                    onClick={() => handleManifestTransition(f.id, 'Dispatched')}
                                    className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-semibold cursor-pointer"
                                  >
                                    Dispatch
                                  </button>
                                )}
                                {f.st === 'Dispatched' && (
                                  <button
                                    type="button"
                                    onClick={() => handleManifestTransition(f.id, 'Arrived')}
                                    className="min-h-[36px] rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1 text-xs font-semibold cursor-pointer"
                                  >
                                    Receive inbound
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* USERS */}
            {activeTab === 'Users' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleAddUser}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6"
                >
                  <h2 className="font-display text-2xl font-bold">Add staff</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Authorize a team member&apos;s Google email address and assign their operational role.
                  </p>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="u-name">Full name</label>
                      <input
                        id="u-name"
                        type="text"
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="u-email">Google email</label>
                      <input
                        id="u-email"
                        type="email"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="u-role">Role</label>
                      <select
                        id="u-role"
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value as StaffRole)}
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3 py-2 text-sm"
                      >
                        <option value="staff">Staff: scan, update, POD</option>
                        <option value="manager">Ship manager: staff + manifests</option>
                        <option value="admin">Admin: everything</option>
                      </select>
                    </div>
                  </div>
                  {userMsg && <p className="mt-3 text-sm font-semibold">{userMsg}</p>}
                  <div className="mt-4">
                    <button
                      type="submit"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-5 py-2 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add user
                    </button>
                  </div>
                </form>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h3 className="font-display text-2xl font-bold mb-3">Team</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        <tr>
                          <td className="py-2.5 pr-3">info.gjoseph@gmail.com<br /><span className="text-xs text-slate-500">Owner (Bootstrap)</span></td>
                          <td className="py-2.5 pr-3 font-medium">admin</td>
                          <td className="py-2.5 text-right text-xs text-slate-400">Protected</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-3">firstprince72@gmail.com<br /><span className="text-xs text-slate-500">Owner (Bootstrap)</span></td>
                          <td className="py-2.5 pr-3 font-medium">admin</td>
                          <td className="py-2.5 text-right text-xs text-slate-400">Protected</td>
                        </tr>
                        {staffList.map((u) => (
                          <tr key={u.emailKey}>
                            <td className="py-2.5 pr-3">
                              {u.email}
                              <br />
                              <span className="text-xs text-slate-500">{u.name}</span>
                            </td>
                            <td className="py-2.5 pr-3">
                              <select
                                value={u.role}
                                onChange={(e) => handleChangeUserRole(u.emailKey, e.target.value as StaffRole)}
                                aria-label={`Role for ${u.email}`}
                                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-2.5 py-1 text-sm"
                              >
                                <option value="staff">staff</option>
                                <option value="manager">manager</option>
                                <option value="admin">admin</option>
                              </select>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveUser(u.emailKey)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-400 px-3 py-1 text-xs font-semibold text-red-700 dark:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS */}
            {activeTab === 'Settings' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                <h2 className="font-display text-2xl font-bold">Company logo</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Shown on every printed waybill (top left) and in the site header across Web, iOS, and Android.
                </p>
                <div className="my-5 max-w-[260px]">
                  <BrandLogo logoData={logoData} className="h-14 w-auto" />
                </div>
                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] cursor-pointer">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Upload logo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleLogoUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleResetLogo}
                    className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold cursor-pointer"
                  >
                    Use default
                  </button>
                </div>
              </div>
            )}

            {/* PLATFORM & CI/CD */}
            {activeTab === 'Platform & CI/CD' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h2 className="font-display text-2xl font-bold">
                    Cross-Platform Runtime &amp; Configuration Matrix
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Active client runtime: <strong>{platformConfig.platform.toUpperCase()}</strong> · Environment:{' '}
                    <strong>{platformConfig.environment}</strong> · Standalone PWA:{' '}
                    <strong>{platformConfig.isStandalone ? 'Yes' : 'Browser'}</strong> · Version:{' '}
                    <span className="font-mono-tabular">{platformConfig.appVersion}</span>
                  </p>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Config Key</th>
                          <th className="py-2 pr-3 font-semibold">Scope</th>
                          <th className="py-2 pr-3 font-semibold">Targets</th>
                          <th className="py-2 font-semibold">Purpose</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {CONFIG_MATRIX.map((row) => (
                          <tr key={row.key}>
                            <td className="py-2.5 pr-3 font-mono-tabular text-xs font-semibold">{row.key}</td>
                            <td className="py-2.5 pr-3 text-xs">{row.scope}</td>
                            <td className="py-2.5 pr-3 text-xs">{row.platforms}</td>
                            <td className="py-2.5 text-xs text-slate-600 dark:text-slate-300">{row.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h3 className="font-display text-2xl font-bold">Unified Delivery Pipeline</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Full architecture roadmap, Flutter/React Native store packaging blueprint, and GitHub Actions workflow are maintained in{' '}
                    <span className="font-mono-tabular text-xs">docs/ARCHITECTURE_AND_ROADMAP.md</span> and{' '}
                    <span className="font-mono-tabular text-xs">.github/workflows/unified-deploy.yml</span>.
                  </p>
                </div>
              </div>
            )}

            {/* SMS & WEBHOOKS */}
            {activeTab === 'SMS & Webhooks' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                        <MessageSquare className="h-5 w-5 text-[#c9541d] dark:text-[#f5a300]" aria-hidden="true" />
                        Automated Recipient SMS &amp; Webhook Service
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        Automatically notifies the recipient&apos;s phone number whenever a shipment status changes via Scan, POD delivery, Manifest dispatch/arrival, or the signed status webhook.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadNotifications()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Refresh logs
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#f8fafc] dark:bg-[#0b1522] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Twilio Messaging Provider
                      </div>
                      <div className="mt-1 font-semibold">
                        {notifOverview?.twilioConfigured ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Connected (Live SMS active)
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-300">
                            Awaiting server secrets (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-xs text-slate-500">
                        Status callback URL:{' '}
                        <span className="font-mono-tabular">
                          {notifOverview?.twilioCallbackPath ?? '/api/webhooks/twilio/status'}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#f8fafc] dark:bg-[#0b1522] p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Signed Status Webhooks
                      </div>
                      <div className="mt-1 font-semibold">
                        {notifOverview?.webhookConfigured ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Configured (HMAC-SHA256 verified)
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">
                            Optional (STATUS_WEBHOOK_URL / STATUS_WEBHOOK_SECRET)
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-xs text-slate-500">
                        Inbound status webhook:{' '}
                        <span className="font-mono-tabular">
                          {notifOverview?.inboundWebhookPath ?? '/api/webhooks/shipment-status'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleResendSms} className="mt-5 flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={resendWaybillId}
                      onChange={(e) => setResendWaybillId(e.target.value)}
                      placeholder="Waybill number to trigger SMS (e.g. E31401135221)"
                      className="flex-1 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1d30] px-3.5 py-2 text-sm font-mono-tabular"
                    />
                    <button
                      type="submit"
                      disabled={notifBusy}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#12263f] dark:bg-[#f5a300] px-4 py-2 text-sm font-semibold text-white dark:text-[#12263f] disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      {notifBusy ? 'Sending...' : 'Send SMS update'}
                    </button>
                  </form>

                  {notifMsg && (
                    <p
                      className={`mt-3 text-sm font-semibold ${
                        notifMsg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {notifMsg.text}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13233a] p-5 sm:p-6">
                  <h3 className="font-display text-2xl font-bold mb-3">Notification Delivery Log</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Waybill</th>
                          <th className="py-2 pr-3 font-semibold">Recipient</th>
                          <th className="py-2 pr-3 font-semibold">Milestone</th>
                          <th className="py-2 pr-3 font-semibold">Provider</th>
                          <th className="py-2 pr-3 font-semibold">Delivery</th>
                          <th className="py-2 font-semibold">Message / Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {!notifOverview || notifOverview.logs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-500">
                              No SMS or webhook events recorded yet. Update any shipment status to trigger an automated notification.
                            </td>
                          </tr>
                        ) : (
                          notifOverview.logs.map((log) => (
                            <tr key={log.id} className="align-top">
                              <td className="py-2.5 pr-3 font-mono-tabular font-semibold whitespace-nowrap">
                                {log.shipmentId}
                              </td>
                              <td className="py-2.5 pr-3">
                                <div className="font-medium">{log.recipientName}</div>
                                <div className="font-mono-tabular text-xs text-slate-500">
                                  {log.recipientPhone}
                                </div>
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">{log.statusLabel}</td>
                              <td className="py-2.5 pr-3 uppercase text-xs font-semibold">
                                {log.provider}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                <span
                                  className={`font-semibold text-xs ${
                                    log.deliveryStatus === 'delivered' ||
                                    log.deliveryStatus === 'sent' ||
                                    log.deliveryStatus === 'queued'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : log.deliveryStatus === 'failed' ||
                                          log.deliveryStatus === 'undelivered'
                                        ? 'text-red-700 dark:text-red-400'
                                        : 'text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {log.deliveryStatus}
                                </span>
                                {log.externalSid && (
                                  <div className="font-mono-tabular text-[11px] text-slate-500">
                                    {log.externalSid}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 text-xs text-slate-600 dark:text-slate-300 max-w-md">
                                <div>{log.messageBody}</div>
                                {log.errorDetail && (
                                  <div className="mt-1 text-amber-700 dark:text-amber-300">
                                    {log.errorDetail}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* QR Code / Barcode Scanner Modal */}
      {showQrScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-[#13233a] p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <QrCode className="h-6 w-6 text-[#12263f] dark:text-[#f5a300]" />
                <h3 className="font-display text-xl font-bold">Scan Waybill QR / Barcode</h3>
              </div>
              <button
                type="button"
                onClick={stopQrCamera}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 mb-4">
              Point your camera at the waybill QR code or barcode label. Alternatively, click any existing shipment below to instantly simulate scanning.
            </p>

            {qrScanError && (
              <div className="mb-4 rounded-lg bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 font-semibold">
                {qrScanError} (Camera simulation / manual selection available below)
              </div>
            )}

            <div className="relative mb-5 overflow-hidden rounded-xl bg-black aspect-video flex items-center justify-center border border-slate-700">
              <video
                ref={videoRef}
                playsInline
                muted
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-12 border-2 border-dashed border-[#f5a300] rounded-lg pointer-events-none flex items-center justify-center">
                <div className="bg-black/60 text-white px-3 py-1 rounded text-xs font-mono">
                  Align QR / Barcode in frame
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Or Select Shipment for Instant Test Scan:
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {shipments.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No shipments available.</p>
                ) : (
                  shipments.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleQrWaybillDetected(s.id)}
                      className="w-full text-left flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer text-xs"
                    >
                      <div>
                        <span className="font-mono-tabular font-bold">{s.id}</span>
                        <span className="text-slate-500 ml-2">({s.receiver})</span>
                      </div>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">Scan &amp; Open →</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={stopQrCamera}
                className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close Scanner
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
