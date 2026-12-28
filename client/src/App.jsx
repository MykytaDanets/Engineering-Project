import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import SyncManager from './components/SyncManager';
import RealtimeManager from './components/RealtimeManager';
import ErrorBoundary from './components/ErrorBoundary';
import Settings from './pages/Settings';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyEmail from './pages/VerifyEmail';
import NotFound from './pages/NotFound';
import Privacy from './pages/Privacy';
import Household from './pages/Household';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import Login from './pages/Login';
import Register from './pages/Register';
import Pantry from './pages/Pantry';
import Recipes from './pages/Recipes';
import Pricing from './pages/Pricing';
import BillingSuccess from './pages/BillingSuccess';
import ScanReceipt from './pages/ScanReceipt';
import Planner from './pages/Planner';
import Shopping from './pages/Shopping';

function ProtectedRoute({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  return user ? children : <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}

function PublicRoute({ children }) {
  const { user } = useAuth();
  const { state } = useLocation();
  return user ? <Navigate to={state?.from ?? '/pantry'} replace /> : children;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SyncManager />
          <RealtimeManager />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route
                path="/login"
                element={<PublicRoute><Login /></PublicRoute>}
              />
              <Route
                path="/register"
                element={<PublicRoute><Register /></PublicRoute>}
              />
              <Route
                path="/forgot-password"
                element={<PublicRoute><ForgotPassword /></PublicRoute>}
              />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route
                path="/pantry"
                element={<ProtectedRoute><Pantry /></ProtectedRoute>}
              />
              <Route
                path="/recipes"
                element={<ProtectedRoute><Recipes /></ProtectedRoute>}
              />
              <Route
                path="/scan"
                element={<ProtectedRoute><ScanReceipt /></ProtectedRoute>}
              />
              <Route
                path="/planner"
                element={<ProtectedRoute><Planner /></ProtectedRoute>}
              />
              <Route
                path="/shopping"
                element={<ProtectedRoute><Shopping /></ProtectedRoute>}
              />
              <Route
                path="/household"
                element={<ProtectedRoute><Household /></ProtectedRoute>}
              />
              <Route
                path="/settings"
                element={<ProtectedRoute><Settings /></ProtectedRoute>}
              />
              <Route
                path="/pricing"
                element={<ProtectedRoute><Pricing /></ProtectedRoute>}
              />
              <Route
                path="/billing/success"
                element={<ProtectedRoute><BillingSuccess /></ProtectedRoute>}
              />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
