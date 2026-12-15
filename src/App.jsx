import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { Toaster } from 'react-hot-toast';
import Auth from './Login';
import Dashboard from './Dashboard';
import SolicitudFondos from './SolicitudFondos';
import Almacen from './Almacen';

import AdminAnalytics from './AdminAnalytics';
import ProtectedRoute from './ProtectedRoute';
import MobileApp from './mobile/MobileApp';

function esEntornoMovilOApp() {
  if (typeof window === 'undefined') return false;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  return isStandalone || window.innerWidth <= 768;
}

function DashboardOrMobileQR() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const activo = params.get('activo');
  const req = params.get('req');
  const vistaPC = params.get('vista') === 'pc';

  // Si llega escaneando un QR de equipo IT desde teléfono o app PWA instalada, abrir directo en SITC Móvil
  if (activo && !vistaPC && esEntornoMovilOApp()) {
    return <Navigate to={`/movil?tab=equipos_it&activo=${encodeURIComponent(activo)}`} replace />;
  }
  // Si llega desde un enlace de aprobación de requisición (Correo / WhatsApp) en teléfono o app PWA
  if (req && !vistaPC && esEntornoMovilOApp()) {
    return <Navigate to={`/movil?tab=requisiciones&req=${encodeURIComponent(req)}`} replace />;
  }
  return <Dashboard />;
}

function AprobarReqRedirectRoute() {
  const { correlativo } = useParams();
  const cod = encodeURIComponent(correlativo || '');
  if (esEntornoMovilOApp()) {
    return <Navigate to={`/movil?tab=requisiciones&req=${cod}`} replace />;
  }
  return <Navigate to={`/dashboard?tab=requisiciones&req=${cod}`} replace />;
}

function QRRedirectRoute() {
  const { codigo } = useParams();
  const cod = encodeURIComponent(codigo || '');
  if (esEntornoMovilOApp()) {
    return <Navigate to={`/movil?tab=equipos_it&activo=${cod}`} replace />;
  }
  return <Navigate to={`/dashboard?tab=it_inventario&activo=${cod}`} replace />;
}

function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Timeout de seguridad: máximo 2 segundos en pantalla de carga sin importar qué
    const safetyTimeout = setTimeout(() => {
      setLoading(false);
    }, 2000);

    // Cargar sesión desde caché del navegador — SIN consultas bloqueantes a la BD
    supabase.auth.getSession().then(({ data: { session } }) => {
      clearTimeout(safetyTimeout);
      setSession(session);
      setLoading(false);
    }).catch(() => {
      clearTimeout(safetyTimeout);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (_event === 'SIGNED_IN' || _event === 'TOKEN_REFRESHED' || _event === 'INITIAL_SESSION') {
        setSession(session);
        setLoading(false);
      } else if (_event === 'SIGNED_OUT') {
        setSession(null);
        setLoading(false);
      }
    });

    return () => {
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
    };
  }, []);

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', marginTop: '50px' }}>Cargando sistema de Total Clean...</div>;

  return (
    <Router>
      <Toaster
        position="top-center"
        containerStyle={{ zIndex: 999999 }}
        toastOptions={{
          duration: 5000,
          style: {
            background: '#ffffff',
            color: '#1e293b',
            borderRadius: '16px',
            padding: '16px 24px',
            fontSize: '14px',
            fontWeight: '600',
            fontFamily: "'Inter', sans-serif",
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            border: '1px solid rgba(226, 232, 240, 0.8)',
            maxWidth: '450px',
          },
          success: {
            style: {
              background: '#f0fdf4',
              color: '#166534',
              border: '1px solid #bbf7d0',
            },
            iconTheme: {
              primary: '#10b981',
              secondary: '#fff',
            },
          },
          error: {
            style: {
              background: '#fef2f2',
              color: '#991b1b',
              border: '1px solid #fecaca',
            },
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />

      <Routes>
        {/* Si hay sesión, al entrar a "/" respeta redirección post-login (ej. QR) o manda a Móvil / Dashboard */}
        <Route 
          path="/" 
          element={
            !session ? (
              <Auth />
            ) : (() => {
              try {
                const pendingRedirect = sessionStorage.getItem('sitc_redirect_after_login');
                if (pendingRedirect && pendingRedirect.startsWith('/')) {
                  sessionStorage.removeItem('sitc_redirect_after_login');
                  return <Navigate to={pendingRedirect} replace />;
                }
              } catch {
                // ignore storage errors
              }
              return (typeof window !== 'undefined' && (localStorage.getItem('sitc_preferred_view') === 'movil' || window.innerWidth <= 768))
                ? <Navigate to="/movil" />
                : <Navigate to="/dashboard" />;
            })()
          } 
        />

        {/* Rutas protegidas */}
        <Route path="/dashboard" element={<ProtectedRoute session={session}><DashboardOrMobileQR /></ProtectedRoute>} />
        <Route path="/qr/:codigo" element={<ProtectedRoute session={session}><QRRedirectRoute /></ProtectedRoute>} />
        <Route path="/aprobar-req/:correlativo" element={<ProtectedRoute session={session}><AprobarReqRedirectRoute /></ProtectedRoute>} />
        <Route path="/movil" element={<ProtectedRoute session={session}><MobileApp /></ProtectedRoute>} />
        <Route path="/m" element={<Navigate to="/movil" replace />} />
        <Route path="/SolicitudFondos" element={<ProtectedRoute session={session}><SolicitudFondos session={session} /></ProtectedRoute>} />
        <Route path="/almacen" element={<ProtectedRoute session={session}><Almacen /></ProtectedRoute>} />
        <Route path="/admin/analytics" element={<ProtectedRoute session={session}><AdminAnalytics /></ProtectedRoute>} />
      </Routes>
    </Router>
  );
}

export default App;
// update v2