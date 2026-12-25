import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import SyncManager from './components/SyncManager';
import RealtimeManager from './components/RealtimeManager';
import Settings from './pages/Settings';
import Household from './pages/Household';
import { AuthProvider, useAuth } from './context/AuthContext';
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
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
