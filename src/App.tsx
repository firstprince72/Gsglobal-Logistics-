import React, { useEffect, useState } from 'react';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PublicPortal } from './components/PublicPortal';
import { StaffPortal } from './components/StaffPortal';
import { WaybillModal } from './components/WaybillModal';
import { auth } from './lib/firebase';
import type { Shipment } from './types/logistics';

export default function App() {
  const [view, setView] = useState<'public' | 'staff'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin' ? 'staff' : 'public',
  );
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('gsg_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [logoData, setLogoData] = useState('');
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [activeWaybill, setActiveWaybill] = useState<Shipment | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('gsg_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('gsg_theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    const handleHashChange = () => {
      setView(window.location.hash === '#admin' ? 'staff' : 'public');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    fetch('/api/settings/logo')
      .then((r) => (r.ok ? r.json() : { data: '' }))
      .then((res) => {
        if (typeof res?.data === 'string') setLogoData(res.data);
      })
      .catch(() => {});
  }, []);

  const openStaffView = () => {
    window.location.hash = '#admin';
    setView('staff');
    window.scrollTo(0, 0);
  };

  const openPublicView = () => {
    window.location.hash = '';
    setView('public');
    window.scrollTo(0, 0);
  };

  const handleStatusChange = async (id: string, status: number) => {
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/shipments/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status, location: `Updated by ${user.displayName || user.email}` }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Shipment;
      setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveWaybill(updated);
    }
  };

  const handleSavePod = async (
    id: string,
    payload: {
      podImage?: string | null;
      receivedBy?: string;
      podNote?: string;
      eventPrefix?: string;
    },
  ) => {
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/shipments/${encodeURIComponent(id)}/pod`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save POD');
    }
    const updated = data as Shipment;
    setShipments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setActiveWaybill(updated);
  };

  return (
    <>
      {view === 'public' ? (
        <PublicPortal
          logoData={logoData}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenStaff={openStaffView}
        />
      ) : (
        <StaffPortal
          logoData={logoData}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onBackPublic={openPublicView}
          onOpenWaybill={(w) => setActiveWaybill(w)}
          onLogoUpdated={(next) => setLogoData(next)}
          shipments={shipments}
          setShipments={setShipments}
        />
      )}

      {activeWaybill && (
        <WaybillModal
          shipment={activeWaybill}
          logoData={logoData}
          onClose={() => setActiveWaybill(null)}
        />
      )}

      <OfflineIndicator />
    </>
  );
}
