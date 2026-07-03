import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

export type SubscriptionTier   = 'free' | 'pro';
export type SubscriptionStatus = 'free' | 'active' | 'trialing' | 'past_due' | 'canceled' | 'inactive';

export interface BmProfile {
  id:                    string;
  display_name:          string | null;
  stripe_customer_id:    string | null;
  stripe_subscription_id: string | null;
  subscription_tier:     SubscriptionTier;
  subscription_status:   SubscriptionStatus;
  subscription_end_date: string | null;
  extra_device_slots:    number;
  credits_balance:       number;
}

// ── Free-tier hard limits ──────────────────────────────────────────────────
export const FREE_BOX_LIMIT               = 5;
export const FREE_MONTHLY_SHIPMENT_LIMIT  = 25;
export const INCLUDED_DEVICE_SLOTS        = 3;

interface SubContextType {
  profile:              BmProfile | null;
  loading:              boolean;
  isPro:                boolean;
  isReadOnly:           boolean;   // expired / past_due but was pro
  boxCount:             number;
  monthlyShipmentCount: number;
  atBoxLimit:           boolean;
  atShipmentLimit:      boolean;
  refresh:              () => Promise<void>;
  startCheckout:        (extraDevices?: number) => Promise<void>;
  openBillingPortal:    () => Promise<void>;
}

const SubContext = createContext<SubContextType | null>(null);

export function SubProvider({ children }: { children: ReactNode }) {
  const { user, session } = useAuth();
  const [profile,              setProfile]              = useState<BmProfile | null>(null);
  const [loading,              setLoading]              = useState(true);
  const [boxCount,             setBoxCount]             = useState(0);
  const [monthlyShipmentCount, setMonthlyShipmentCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!user) { setProfile(null); setLoading(false); return; }

    const [{ data: prof }, { count: bc }, { count: sc }] = await Promise.all([
      supabase.from('bm_profiles').select('*').eq('id', user.id).single(),
      supabase.from('bm_boxes').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('bm_shipments')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
    ]);

    setProfile(prof as BmProfile ?? null);
    setBoxCount(bc ?? 0);
    setMonthlyShipmentCount(sc ?? 0);
    setLoading(false);
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const isPro = (
    profile?.subscription_tier   === 'pro' &&
    (profile?.subscription_status === 'active' || profile?.subscription_status === 'trialing')
  );

  const isReadOnly = (
    profile?.subscription_tier   === 'pro' &&
    (profile?.subscription_status === 'past_due' || profile?.subscription_status === 'canceled')
  );

  const atBoxLimit      = !isPro && boxCount             >= FREE_BOX_LIMIT;
  const atShipmentLimit = !isPro && monthlyShipmentCount >= FREE_MONTHLY_SHIPMENT_LIMIT;

  // ── Stripe helpers ─────────────────────────────────────────────────────────

  async function callEdgeFn(name: string, body: object) {
    const token = session?.access_token;
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type':  'application/json',
        },
        body: JSON.stringify(body),
      }
    );
    return res.json() as Promise<{ url?: string; error?: string }>;
  }

  async function startCheckout(extraDevices = 0) {
    const { url, error } = await callEdgeFn('create-checkout', {
      extra_devices: extraDevices,
      success_url:   `${window.location.origin}?checkout=success`,
      cancel_url:    `${window.location.origin}?checkout=cancel`,
    });
    if (error) { alert(`Checkout error: ${error}`); return; }
    if (url)   window.location.href = url;
  }

  async function openBillingPortal() {
    const { url, error } = await callEdgeFn('customer-portal', {
      return_url: window.location.origin,
    });
    if (error) { alert(`Portal error: ${error}`); return; }
    if (url)   window.location.href = url;
  }

  return (
    <SubContext.Provider value={{
      profile, loading, isPro, isReadOnly,
      boxCount, monthlyShipmentCount, atBoxLimit, atShipmentLimit,
      refresh, startCheckout, openBillingPortal,
    }}>
      {children}
    </SubContext.Provider>
  );
}

export function useSub() {
  const ctx = useContext(SubContext);
  if (!ctx) throw new Error('useSub must be inside SubProvider');
  return ctx;
}
