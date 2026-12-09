import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client';
import type { Order, Trip, User } from './types';
import { Navbar, type NavTab } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { HelpGuideModal } from './components/HelpGuideModal';
import { ExplorePage } from './pages/ExplorePage';
import { RequestsPage } from './pages/RequestsPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { OrdersPage } from './pages/OrdersPage';
import { JastiperStudioPage } from './pages/JastiperStudioPage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('explore');
  const [user, setUser] = useState<User | null>(null);
  const [escrowHeldIdr, setEscrowHeldIdr] = useState(0);
  const [orders, setOrders] = useState<Order[]>([]);
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [studioLoading, setStudioLoading] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [toast, setToast] = useState('');

  const [deepTripId, setDeepTripId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('trip');
    const parsed = raw ? Number(raw) : NaN;
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  });

  const clearDeepTrip = useCallback(() => {
    setDeepTripId(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('trip')) {
        url.searchParams.delete('trip');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    }
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshAuthedData = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setOrders([]);
      setMyTrips([]);
      setEscrowHeldIdr(0);
      setStudioLoading(false);
      return;
    }
    setStudioLoading(true);
    try {
      const me = await api.me();
      setUser(me.user);
      setEscrowHeldIdr(me.escrowHeldIdr);
      if (me.user.role === 'jastiper') {
        const [ordRes, tripRes] = await Promise.all([
          api.listOrders(),
          api.listTrips({ mine: true }),
        ]);
        setOrders(ordRes.orders);
        setMyTrips(tripRes.trips);
      } else {
        const ordRes = await api.listOrders();
        setOrders(ordRes.orders);
        setMyTrips([]);
      }
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setStudioLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuthedData();
  }, [refreshAuthedData]);

  const handleLogout = async () => {
    if (
      user?.isGuest &&
      orders.some((o) => o.clientId === user.id) &&
      typeof window !== 'undefined' &&
      !window.confirm(
        'Anda masih memakai Mode Tamu dan memiliki pesanan aktif. Keluar akan menghapus akses ke pesanan Tamu ini di browser ini. Lanjutkan keluar?',
      )
    ) {
      return;
    }
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken('');
    setUser(null);
    setOrders([]);
    setMyTrips([]);
    notify('Anda telah keluar dari akun JastipGo.');
  };

  const pendingOrdersCount = orders.filter((o) => {
    if (!user) return false;
    if (user.role === 'client') {
      return (
        o.clientId === user.id &&
        (o.status === 'AWAITING_PAYMENT' ||
          o.status === 'SHIPPED_LOCAL' ||
          (o.escrowStatus === 'DP_HELD' && o.remainingAmountIdr > 0))
      );
    }
    return (
      o.jastiperId === user.id &&
      (o.status === 'PENDING_CONFIRMATION' ||
        o.status === 'PURCHASING' ||
        (o.status === 'IN_TRANSIT' && o.escrowStatus === 'HELD'))
    );
  }).length;

  return (
    <div className="app-shell">
      <Navbar
        activeTab={activeTab}
        onNavigate={setActiveTab}
        user={user}
        pendingOrdersCount={pendingOrdersCount}
        onOpenAuth={() => setShowAuth(true)}
        onOpenHelp={() => setShowHelp(true)}
        onLogout={handleLogout}
      />

      <main className="page-container">
        {activeTab === 'explore' && (
          <ExplorePage
            user={user}
            initialTripId={deepTripId}
            onClearInitialTrip={clearDeepTrip}
            onNotify={notify}
            onRequireAuth={() => setShowAuth(true)}
            onGuestCreated={(guestUser) => {
              setUser(guestUser);
            }}
            onOrderCreated={() => {
              clearDeepTrip();
              refreshAuthedData();
              setActiveTab('orders');
              notify('Titipan diajukan! Pantau konfirmasi & pembayaran Rekber di Pesanan Saya.');
            }}
          />
        )}

        {activeTab === 'requests' && (
          <RequestsPage
            user={user}
            onRequireAuth={() => setShowAuth(true)}
            onGuestCreated={(guestUser) => {
              setUser(guestUser);
              refreshAuthedData();
            }}
            onOrderCreated={() => {
              refreshAuthedData();
              setActiveTab('orders');
              notify('Penawaran diterima! Silakan lanjutkan pembayaran ke Rekber JastipGo.');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'calculator' && <CalculatorPage />}

        {activeTab === 'orders' && (
          <OrdersPage
            user={user}
            orders={orders}
            onRefresh={refreshAuthedData}
            onRequireAuth={() => setShowAuth(true)}
            onNotify={notify}
          />
        )}

        {activeTab === 'studio' && (
          <JastiperStudioPage
            user={user}
            escrowHeldIdr={escrowHeldIdr}
            orders={orders}
            myTrips={myTrips}
            loading={studioLoading}
            onRefresh={refreshAuthedData}
            onRequireAuth={() => setShowAuth(true)}
            onNotify={notify}
          />
        )}
      </main>

      {showAuth && (
        <AuthModal
          currentUser={user}
          onClose={() => setShowAuth(false)}
          onSuccess={(authedUser, msg) => {
            setShowAuth(false);
            notify(msg);
            refreshAuthedData();
            if (authedUser.role === 'jastiper' && activeTab === 'orders') {
              setActiveTab('studio');
            }
          }}
        />
      )}

      {showHelp && (
        <HelpGuideModal
          initialTab={
            activeTab === 'calculator'
              ? 'customs'
              : activeTab === 'studio'
                ? 'jastiper'
                : 'rekber'
          }
          onClose={() => setShowHelp(false)}
        />
      )}

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <CheckCircle2 size={18} color="var(--status-emerald-border)" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
