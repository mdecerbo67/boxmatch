import { useEffect, useState, ReactNode } from 'react';
import { supabase } from './lib/supabase';
import { getDeviceId, getDeviceName } from './lib/deviceId';
import { useAuth } from './contexts/AuthContext';
import { useSub } from './contexts/SubContext';
import { INCLUDED_DEVICE_SLOTS } from './contexts/SubContext';

type Status = 'checking' | 'allowed' | 'blocked';

interface BlockInfo {
  current: number;
  max:     number;
}

export default function DeviceGate({ children }: { children: ReactNode }) {
  const { signOut }            = useAuth();
  const { isPro, profile, refresh, startCheckout, openBillingPortal } = useSub();
  const [status,    setStatus]    = useState<Status>('checking');
  const [blockInfo, setBlockInfo] = useState<BlockInfo | null>(null);
  const [devices,   setDevices]   = useState<{ id: string; device_name: string | null; last_seen_at: string }[]>([]);
  const [revoking,  setRevoking]  = useState<string | null>(null);

  useEffect(() => {
    async function check() {
      const fp   = getDeviceId();
      const name = getDeviceName();

      const { data, error } = await supabase.rpc('bm_register_device', {
        p_fingerprint: fp,
        p_device_name: name,
      });

      if (error) {
        // If RPC fails, allow through (fail open for UX, server enforces limits)
        console.error('Device check failed:', error.message);
        setStatus('allowed');
        return;
      }

      if (data.allowed) {
        setStatus('allowed');
      } else {
        setBlockInfo({ current: data.current, max: data.max });
        // Load device list so user can revoke
        const { data: devList } = await supabase
          .from('bm_devices')
          .select('id, device_name, last_seen_at')
          .eq('is_active', true)
          .order('last_seen_at', { ascending: false });
        setDevices(devList ?? []);
        setStatus('blocked');
      }
    }
    check();
  }, []);

  async function handleRevoke(deviceId: string) {
    setRevoking(deviceId);
    await supabase
      .from('bm_devices')
      .update({ is_active: false })
      .eq('id', deviceId);

    // Re-run registration after revoke
    const fp   = getDeviceId();
    const name = getDeviceName();
    const { data } = await supabase.rpc('bm_register_device', {
      p_fingerprint: fp,
      p_device_name: name,
    });
    if (data?.allowed) {
      await refresh();
      setStatus('allowed');
    } else {
      const { data: devList } = await supabase
        .from('bm_devices')
        .select('id, device_name, last_seen_at')
        .eq('is_active', true)
        .order('last_seen_at', { ascending: false });
      setDevices(devList ?? []);
    }
    setRevoking(null);
  }

  if (status === 'checking') {
    return (
      <div className="gate-shell">
        <div className="gate-spinner">Verifying device…</div>
      </div>
    );
  }

  if (status === 'blocked') {
    const maxIncluded = INCLUDED_DEVICE_SLOTS + (profile?.extra_device_slots ?? 0);
    return (
      <div className="gate-shell">
        <div className="gate-card">
          <p className="gate-icon">🔒</p>
          <h2>Device limit reached</h2>
          <p className="gate-sub">
            Your account allows <strong>{maxIncluded} device{maxIncluded !== 1 ? 's' : ''}</strong> ({blockInfo?.current} already registered).
            Remove an old device or add more slots to continue.
          </p>

          {devices.length > 0 && (
            <div className="device-list">
              <p className="card-label" style={{ marginBottom: '0.5rem' }}>Registered devices</p>
              {devices.map(d => (
                <div key={d.id} className="device-row">
                  <span>
                    {d.device_name ?? 'Unknown'}{' '}
                    <span className="device-last">· last seen {new Date(d.last_seen_at).toLocaleDateString()}</span>
                  </span>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleRevoke(d.id)}
                    disabled={revoking === d.id}
                  >
                    {revoking === d.id ? '…' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="gate-actions">
            {isPro ? (
              <button className="btn btn-primary" onClick={() => startCheckout(1)}>
                Add 1 more device — $2/mo
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => startCheckout(0)}>
                Upgrade to Pro (3 devices included) — $9/mo
              </button>
            )}
            {isPro && (
              <button className="btn btn-ghost" onClick={openBillingPortal}>
                Manage subscription
              </button>
            )}
            <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
