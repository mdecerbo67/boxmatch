import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SubProvider }           from './contexts/SubContext';
import AuthPage                  from './AuthPage';
import DeviceGate                from './DeviceGate';
import Dashboard                 from './Dashboard';

function Inner() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="gate-shell">
        <div className="gate-spinner">Loading…</div>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  return (
    <SubProvider>
      <DeviceGate>
        <Dashboard />
      </DeviceGate>
    </SubProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Inner />
    </AuthProvider>
  );
}
