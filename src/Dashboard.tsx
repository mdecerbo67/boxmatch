import { useState, useEffect, useCallback } from 'react';
import { supabase } from './lib/supabase';
import { useAuth } from './contexts/AuthContext';
import { useSub, FREE_BOX_LIMIT, FREE_MONTHLY_SHIPMENT_LIMIT } from './contexts/SubContext';
import { matchBoxes } from './matchBoxes';
import { BoxSize, FragilityTier, MatchResult, ShipmentLog } from './types';

// ── Constants ──────────────────────────────────────────────────────────────

const PADDING_MAP: Record<Exclude<FragilityTier, 'custom'>, number> = {
  basic: 1, standard: 2, fragile: 4,
};

const TIER_KEY = 'boxmatch_tier';

function loadTier(): FragilityTier {
  const s = localStorage.getItem(TIER_KEY);
  return (s === 'basic' || s === 'standard' || s === 'fragile' || s === 'custom') ? s : 'standard';
}

// ── Types ──────────────────────────────────────────────────────────────────

interface PendingUse {
  results:        MatchResult[];
  itemL:          number;
  itemW:          number;
  itemH:          number;
  tier:           FragilityTier;
  padding:        number;
  selectedBoxId:  string;
  notes:          string;
}

// ── Component ──────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user, signOut }                = useAuth();
  const {
    isPro, isReadOnly,
    boxCount, monthlyShipmentCount,
    atBoxLimit, atShipmentLimit,
    refresh: refreshSub,
    startCheckout, openBillingPortal,
  } = useSub();

  // ── Box inventory ──
  const [boxes,    setBoxes]    = useState<BoxSize[]>([]);
  const [loadingB, setLoadingB] = useState(true);

  // ── Add box form ──
  const [newL,    setNewL]    = useState('');
  const [newW,    setNewW]    = useState('');
  const [newH,    setNewH]    = useState('');
  const [newQty,  setNewQty]  = useState('1');
  const [newCost, setNewCost] = useState('');
  const [addErr,  setAddErr]  = useState('');

  // ── Find form ──
  const [itemL,      setItemL]      = useState('');
  const [itemW,      setItemW]      = useState('');
  const [itemH,      setItemH]      = useState('');
  const [tier,       setTier]       = useState<FragilityTier>(loadTier);
  const [customPad,  setCustomPad]  = useState('0');
  const [findErr,    setFindErr]    = useState('');
  const [results,    setResults]    = useState<MatchResult[]>([]);
  const [searched,   setSearched]   = useState(false);

  // ── Complete shipment ──
  const [pending,       setPending]       = useState<PendingUse | null>(null);
  const [completeErr,   setCompleteErr]   = useState('');
  const [completing,    setCompleting]    = useState(false);

  // ── History ──
  const [logs,        setLogs]        = useState<ShipmentLog[]>([]);
  const [loadingL,    setLoadingL]    = useState(true);
  const [showHistory, setShowHistory] = useState(false);

  // ── Load boxes from Supabase ──
  const fetchBoxes = useCallback(async () => {
    if (!user) return;
    setLoadingB(true);
    const { data } = await supabase
      .from('bm_boxes')
      .select('id, l, w, h, quantity, cost')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    setBoxes((data as BoxSize[]) ?? []);
    setLoadingB(false);
  }, [user]);

  // ── Load shipment history from Supabase ──
  const fetchLogs = useCallback(async () => {
    if (!user) return;
    setLoadingL(true);
    const { data } = await supabase
      .from('bm_shipments')
      .select('id, item_l, item_w, item_h, tier, padding, box_l, box_w, box_h, box_cost, notes, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    const mapped: ShipmentLog[] = (data ?? []).map((r: Record<string, unknown>) => ({
      id:        r.id as string,
      timestamp: new Date(r.created_at as string).getTime(),
      itemL:     Number(r.item_l), itemW: Number(r.item_w), itemH: Number(r.item_h),
      tier:      r.tier as FragilityTier,
      padding:   Number(r.padding),
      boxUsed: {
        id: '', l: Number(r.box_l), w: Number(r.box_w), h: Number(r.box_h),
        quantity: 0, cost: Number(r.box_cost),
      },
      cost:  Number(r.box_cost),
      notes: (r.notes as string) || '',
    }));
    setLogs(mapped);
    setLoadingL(false);
  }, [user]);

  useEffect(() => { fetchBoxes(); fetchLogs(); }, [fetchBoxes, fetchLogs]);
  useEffect(() => { localStorage.setItem(TIER_KEY, tier); }, [tier]);

  // ── Derived ──
  const activePadding = tier === 'custom'
    ? (parseFloat(customPad) >= 0 ? parseFloat(customPad) : 0)
    : PADDING_MAP[tier];

  const il = parseFloat(itemL), iw = parseFloat(itemW), ih = parseFloat(itemH);
  const hasDims = il > 0 && iw > 0 && ih > 0;
  const paddedPreview = hasDims
    ? `${(il + 2 * activePadding).toFixed(1)}" × ${(iw + 2 * activePadding).toFixed(1)}" × ${(ih + 2 * activePadding).toFixed(1)}"`
    : null;

  const selectedBox   = pending ? boxes.find(b => b.id === pending.selectedBoxId) ?? null : null;
  const totalOnHand   = boxes.reduce((s, b) => s + (b.cost ?? 0) * b.quantity, 0);
  const totalShipped  = logs.reduce((s, l) => s + l.cost, 0);

  // ── Handlers ──

  async function handleAddBox() {
    setAddErr('');
    if (atBoxLimit && !isPro) { setAddErr(`Free plan is limited to ${FREE_BOX_LIMIT} box types. Upgrade to Pro for unlimited.`); return; }

    const l = parseFloat(newL), w = parseFloat(newW), h = parseFloat(newH);
    const qty  = parseInt(newQty, 10);
    const cost = newCost !== '' ? parseFloat(newCost) : null;

    if ([l, w, h].some(v => isNaN(v) || v <= 0)) { setAddErr('All dimensions must be positive numbers.'); return; }
    if (isNaN(qty) || qty <= 0)                    { setAddErr('Quantity must be a positive integer.'); return; }
    if (cost !== null && (isNaN(cost) || cost < 0)){ setAddErr('Cost must be 0 or greater.'); return; }

    const { data, error } = await supabase
      .from('bm_boxes')
      .insert({ user_id: user!.id, l, w, h, quantity: qty, cost })
      .select()
      .single();

    if (error) { setAddErr(error.message); return; }

    setBoxes(prev => [...prev, data as BoxSize]);
    setNewL(''); setNewW(''); setNewH(''); setNewQty('1'); setNewCost('');
    refreshSub();
  }

  async function handleDelete(id: string) {
    await supabase.from('bm_boxes').delete().eq('id', id);
    setBoxes(prev => prev.filter(b => b.id !== id));
    setResults(prev => prev.filter(r => r.box.id !== id));
    if (pending?.selectedBoxId === id) setPending(null);
    refreshSub();
  }

  function handleFind() {
    setFindErr(''); setSearched(false); setPending(null);
    const l = parseFloat(itemL), w = parseFloat(itemW), h = parseFloat(itemH);
    if ([l, w, h].some(v => isNaN(v) || v <= 0)) { setFindErr('Item dimensions must be positive numbers.'); return; }
    const padding = tier === 'custom' ? parseFloat(customPad) : PADDING_MAP[tier];
    if (isNaN(padding) || padding < 0) { setFindErr('Custom padding must be 0 or greater.'); return; }
    if (boxes.filter(b => b.quantity > 0).length === 0) { setFindErr('Add at least one box with stock to your inventory first.'); return; }
    setResults(matchBoxes(l, w, h, padding, boxes));
    setSearched(true);
  }

  function handleStartComplete(boxId: string) {
    const l = parseFloat(itemL), w = parseFloat(itemW), h = parseFloat(itemH);
    const padding = tier === 'custom' ? parseFloat(customPad) : PADDING_MAP[tier];
    setPending({ results, itemL: l, itemW: w, itemH: h, tier, padding, selectedBoxId: boxId, notes: '' });
    setCompleteErr('');
  }

  async function handleConfirmShipment() {
    if (!pending || !user) return;
    if (atShipmentLimit && !isPro) {
      setCompleteErr(`Free plan allows ${FREE_MONTHLY_SHIPMENT_LIMIT} shipments/month. Upgrade to Pro for unlimited.`);
      return;
    }
    setCompleteErr(''); setCompleting(true);

    const box = boxes.find(b => b.id === pending.selectedBoxId);
    if (!box)           { setCompleteErr('Selected box not found.'); setCompleting(false); return; }
    if (box.quantity <= 0) { setCompleteErr('That box is out of stock.'); setCompleting(false); return; }

    // Decrement qty
    const { error: upErr } = await supabase
      .from('bm_boxes')
      .update({ quantity: box.quantity - 1 })
      .eq('id', box.id);
    if (upErr) { setCompleteErr(upErr.message); setCompleting(false); return; }

    // Insert shipment log
    const { error: insErr } = await supabase
      .from('bm_shipments')
      .insert({
        user_id:  user.id,
        item_l:   pending.itemL, item_w: pending.itemW, item_h: pending.itemH,
        tier:     pending.tier,  padding: pending.padding,
        box_l:    box.l,  box_w: box.w, box_h: box.h,
        box_cost: box.cost ?? 0,
        notes:    pending.notes,
      });
    if (insErr) { setCompleteErr(insErr.message); setCompleting(false); return; }

    await Promise.all([fetchBoxes(), fetchLogs(), refreshSub()]);
    setPending(null); setResults([]); setSearched(false);
    setItemL(''); setItemW(''); setItemH('');
    setShowHistory(true);
    setCompleting(false);
  }

  // ── Render ──

  const isLocked = isReadOnly;

  return (
    <div className="app">

      {/* ── Header ── */}
      <header className="app-header">
        <div className="header-top">
          <div className="header-brand">
            <span className="header-icon">📦</span>
            <h1>Boxmatch</h1>
          </div>
          <div className="header-meta">
            {isPro ? (
              <span className="plan-chip plan-pro">Pro</span>
            ) : (
              <span className="plan-chip plan-free">Free</span>
            )}
            <button className="btn btn-ghost btn-sm" onClick={openBillingPortal} title="Billing">
              Billing
            </button>
            <button className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
          </div>
        </div>
        <p className="header-sub">Match items to boxes · track usage · manage costs</p>
      </header>

      {/* ── Subscription banners ── */}
      {isLocked && (
        <div className="sub-banner sub-banner-warn">
          ⚠️ Your Pro subscription has lapsed — your data is safe, but adding boxes and logging shipments is paused.{' '}
          <button className="link-btn" onClick={() => startCheckout(0)}>Reactivate Pro →</button>
        </div>
      )}
      {!isPro && !isLocked && (
        <div className="sub-banner sub-banner-info">
          Free plan: <strong>{boxCount}/{FREE_BOX_LIMIT}</strong> box types · <strong>{monthlyShipmentCount}/{FREE_MONTHLY_SHIPMENT_LIMIT}</strong> shipments this month.{' '}
          <button className="link-btn" onClick={() => startCheckout(0)}>Upgrade to Pro for $9/mo →</button>
        </div>
      )}

      {/* ── Main Grid ── */}
      <div className="main-grid">

        {/* ═══ LEFT: Inventory ═══ */}
        <section className="panel">
          <div className="panel-head">
            <h2>Inventory</h2>
            {totalOnHand > 0 && <span className="value-badge">${totalOnHand.toFixed(2)} on hand</span>}
          </div>

          {/* Add box form */}
          <div className={`card${isLocked ? ' card-locked' : ''}`}>
            <p className="card-label">Add Box</p>
            <div className="dim-grid">
              <div className="field">
                <label>L (in)</label>
                <input type="number" value={newL} onChange={e => setNewL(e.target.value)} placeholder="12" min="0.1" step="0.1" disabled={isLocked} />
              </div>
              <div className="field">
                <label>W (in)</label>
                <input type="number" value={newW} onChange={e => setNewW(e.target.value)} placeholder="10" min="0.1" step="0.1" disabled={isLocked} />
              </div>
              <div className="field">
                <label>H (in)</label>
                <input type="number" value={newH} onChange={e => setNewH(e.target.value)} placeholder="8" min="0.1" step="0.1" disabled={isLocked} />
              </div>
            </div>
            <div className="two-col">
              <div className="field">
                <label>Qty</label>
                <input type="number" value={newQty} onChange={e => setNewQty(e.target.value)} placeholder="1" min="1" step="1" disabled={isLocked} />
              </div>
              <div className="field">
                <label>Cost / box ($)</label>
                <input type="number" value={newCost} onChange={e => setNewCost(e.target.value)} placeholder="0.00" min="0" step="0.01" disabled={isLocked} />
              </div>
            </div>
            {addErr && <p className="field-error">{addErr}</p>}
            <button className="btn btn-primary" onClick={handleAddBox} disabled={isLocked}>Add Box</button>
          </div>

          {/* Box table */}
          <div className="card card-flush">
            {loadingB ? (
              <p className="empty-msg">Loading…</p>
            ) : boxes.length === 0 ? (
              <p className="empty-msg">No boxes yet — add one above.</p>
            ) : (
              <table className="inv-table">
                <thead>
                  <tr><th>Size (L×W×H)</th><th>Qty</th><th>$/box</th><th></th></tr>
                </thead>
                <tbody>
                  {boxes.map(box => (
                    <tr key={box.id}>
                      <td className="size-cell">{box.l}×{box.w}×{box.h}"</td>
                      <td className={box.quantity === 0 ? 'qty-empty' : ''}>{box.quantity}</td>
                      <td className="cost-cell-sm">{box.cost != null ? `$${Number(box.cost).toFixed(2)}` : '—'}</td>
                      <td>
                        <button className="btn-del" onClick={() => handleDelete(box.id)} title="Remove" disabled={isLocked}>✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* ═══ RIGHT: Find + Complete ═══ */}
        <section className="panel">
          <div className="panel-head"><h2>Find a Box</h2></div>

          <div className="card">
            <p className="card-label">Item Dimensions</p>
            <div className="dim-grid">
              <div className="field"><label>L (in)</label><input type="number" value={itemL} onChange={e => setItemL(e.target.value)} placeholder="6" min="0.1" step="0.1" /></div>
              <div className="field"><label>W (in)</label><input type="number" value={itemW} onChange={e => setItemW(e.target.value)} placeholder="4" min="0.1" step="0.1" /></div>
              <div className="field"><label>H (in)</label><input type="number" value={itemH} onChange={e => setItemH(e.target.value)} placeholder="3" min="0.1" step="0.1" /></div>
            </div>

            <p className="card-label" style={{ marginTop: '0.75rem' }}>Fragility</p>
            <div className="frag-tabs">
              {(['basic', 'standard', 'fragile', 'custom'] as FragilityTier[]).map(t => (
                <button key={t} className={`frag-tab${tier === t ? ' active' : ''}`} onClick={() => setTier(t)}>
                  {t === 'basic' ? 'Basic +1"' : t === 'standard' ? 'Std +2"' : t === 'fragile' ? 'Fragile +4"' : 'Custom'}
                </button>
              ))}
            </div>

            {tier === 'custom' && (
              <div className="field" style={{ marginTop: '0.5rem' }}>
                <label>Padding per side (in)</label>
                <input type="number" value={customPad} onChange={e => setCustomPad(e.target.value)} min="0" step="0.5" />
              </div>
            )}

            {paddedPreview && (
              <div className="pad-pill">
                <span>+{activePadding}" padding</span>
                <span className="pad-arrow">→</span>
                <strong>{paddedPreview}</strong>
              </div>
            )}

            {findErr && <p className="field-error">{findErr}</p>}
            <button className="btn btn-primary" onClick={handleFind} style={{ marginTop: '0.75rem' }}>Find Box</button>
          </div>

          {/* Results */}
          {searched && (
            <div className="card">
              <p className="card-label">
                {results.length === 0 ? 'No matches' : `${results.length} match${results.length > 1 ? 'es' : ''} found`}
              </p>
              {results.length === 0 ? (
                <p className="empty-msg">No box fits this item with the selected padding.</p>
              ) : (
                <ul className="result-list">
                  {results.map(r => (
                    <li key={r.box.id} className={`result-item${r.bestMatch ? ' best' : ''}${pending?.selectedBoxId === r.box.id ? ' selected' : ''}`}>
                      <div className="result-info">
                        <div className="result-size-row">
                          <span className="result-dims">{r.box.l}×{r.box.w}×{r.box.h}"</span>
                          {r.bestMatch && <span className="badge-best">Best Fit</span>}
                        </div>
                        <div className="result-meta">
                          <span>{r.vWaste.toFixed(0)} in³ waste</span>
                          <span className="dot">·</span>
                          <span>{r.box.quantity} in stock</span>
                          {r.box.cost != null && <><span className="dot">·</span><span>${Number(r.box.cost).toFixed(2)}/box</span></>}
                        </div>
                      </div>
                      <button
                        className={`btn btn-use${pending?.selectedBoxId === r.box.id ? ' btn-use-active' : ''}`}
                        onClick={() => {
                          if (atShipmentLimit && !isPro) { setCompleteErr(`Free plan allows ${FREE_MONTHLY_SHIPMENT_LIMIT} shipments/month.`); return; }
                          handleStartComplete(r.box.id);
                        }}
                        disabled={r.box.quantity === 0 || isLocked}
                      >
                        {pending?.selectedBoxId === r.box.id ? '✓ Selected' : 'Use Box'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {completeErr && !pending && <p className="field-error" style={{ marginTop: '0.5rem' }}>{completeErr}</p>}
            </div>
          )}

          {/* Complete shipment panel */}
          {pending && (
            <div className="card card-complete">
              <p className="card-label">Complete Shipment</p>
              <div className="summary-grid">
                <span className="summary-key">Item</span>
                <span className="summary-val">
                  {pending.itemL}×{pending.itemW}×{pending.itemH}"
                  <span className="tier-chip">{pending.tier} +{pending.padding}"</span>
                </span>
                <span className="summary-key">Box to use</span>
                <select
                  className="box-select"
                  value={pending.selectedBoxId}
                  onChange={e => setPending(p => p ? { ...p, selectedBoxId: e.target.value } : p)}
                >
                  {pending.results.map(r => (
                    <option key={r.box.id} value={r.box.id}>
                      {r.box.l}×{r.box.w}×{r.box.h}" — {r.box.quantity} in stock
                      {r.box.cost != null ? ` — $${Number(r.box.cost).toFixed(2)}` : ''}
                      {r.bestMatch ? ' ★' : ''}
                    </option>
                  ))}
                </select>
                {selectedBox?.cost != null && (
                  <>
                    <span className="summary-key">Cost</span>
                    <span className="cost-highlight">${Number(selectedBox.cost).toFixed(2)}</span>
                  </>
                )}
              </div>
              <div className="field" style={{ marginTop: '0.75rem' }}>
                <label>Notes (optional)</label>
                <input
                  type="text"
                  value={pending.notes}
                  onChange={e => setPending(p => p ? { ...p, notes: e.target.value } : p)}
                  placeholder="e.g. order #1234, fragile glass…"
                />
              </div>
              {completeErr && <p className="field-error">{completeErr}</p>}
              <div className="complete-actions">
                <button className="btn btn-confirm" onClick={handleConfirmShipment} disabled={completing}>
                  {completing ? 'Saving…' : 'Confirm & Deduct'}
                </button>
                <button className="btn btn-ghost" onClick={() => { setPending(null); setCompleteErr(''); }}>Cancel</button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ═══ History ═══ */}
      <div className="history-wrap">
        <button className="history-toggle" onClick={() => setShowHistory(h => !h)}>
          <span className="history-title">Usage History</span>
          <span className="history-stats">
            {logs.length} shipment{logs.length !== 1 ? 's' : ''}
            {totalShipped > 0 ? ` · $${totalShipped.toFixed(2)} total` : ''}
          </span>
          <span className="toggle-chevron">{showHistory ? '▲' : '▼'}</span>
        </button>
        {showHistory && (
          <div className="history-body">
            {loadingL ? (
              <p className="empty-msg" style={{ padding: '1.25rem' }}>Loading…</p>
            ) : logs.length === 0 ? (
              <p className="empty-msg" style={{ padding: '1.25rem' }}>No shipments logged yet.</p>
            ) : (
              <table className="hist-table">
                <thead>
                  <tr><th>Date</th><th>Item</th><th>Tier</th><th>Box Used</th><th>Cost</th><th>Notes</th></tr>
                </thead>
                <tbody>
                  {logs.map(log => (
                    <tr key={log.id}>
                      <td className="date-cell">{new Date(log.timestamp).toLocaleDateString()}</td>
                      <td>{log.itemL}×{log.itemW}×{log.itemH}"</td>
                      <td className="tier-cell">{log.tier}</td>
                      <td>{log.boxUsed.l}×{log.boxUsed.w}×{log.boxUsed.h}"</td>
                      <td className="cost-cell">{log.cost > 0 ? `$${log.cost.toFixed(2)}` : '—'}</td>
                      <td className="notes-cell">{log.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

    </div>
  );
}
