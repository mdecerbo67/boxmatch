import { useState, useEffect } from 'react';
import { BoxSize, FragilityTier, MatchResult, ShipmentLog } from './types';
import { matchBoxes } from './matchBoxes';

// ── Constants ──────────────────────────────────────────────────────────────

const PADDING_MAP: Record<Exclude<FragilityTier, 'custom'>, number> = {
  basic: 1,
  standard: 2,
  fragile: 4,
};

const BOX_KEY = 'boxmatch_boxes';
const TIER_KEY = 'boxmatch_tier';
const LOG_KEY = 'boxmatch_logs';

// ── Helpers ────────────────────────────────────────────────────────────────

function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

function loadBoxes(): BoxSize[] {
  try { return JSON.parse(localStorage.getItem(BOX_KEY) ?? '[]'); }
  catch { return []; }
}

function loadTier(): FragilityTier {
  const s = localStorage.getItem(TIER_KEY);
  if (s === 'basic' || s === 'standard' || s === 'fragile' || s === 'custom') return s;
  return 'standard';
}

function loadLogs(): ShipmentLog[] {
  try { return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]'); }
  catch { return []; }
}

// ── Types ──────────────────────────────────────────────────────────────────

interface PendingUse {
  results: MatchResult[];
  itemL: number;
  itemW: number;
  itemH: number;
  tier: FragilityTier;
  padding: number;
  selectedBoxId: string;
  notes: string;
}

// ── Component ──────────────────────────────────────────────────────────────

export default function App() {
  // ── Inventory state ──
  const [boxes, setBoxes] = useState<BoxSize[]>(loadBoxes);
  const [newL, setNewL] = useState('');
  const [newW, setNewW] = useState('');
  const [newH, setNewH] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newCost, setNewCost] = useState('');
  const [addError, setAddError] = useState('');

  // ── Find form state ──
  const [itemL, setItemL] = useState('');
  const [itemW, setItemW] = useState('');
  const [itemH, setItemH] = useState('');
  const [tier, setTier] = useState<FragilityTier>(loadTier);
  const [customPad, setCustomPad] = useState('0');
  const [findError, setFindError] = useState('');
  const [results, setResults] = useState<MatchResult[]>([]);
  const [searched, setSearched] = useState(false);

  // ── Complete shipment state ──
  const [pending, setPending] = useState<PendingUse | null>(null);
  const [completeError, setCompleteError] = useState('');

  // ── History state ──
  const [logs, setLogs] = useState<ShipmentLog[]>(loadLogs);
  const [showHistory, setShowHistory] = useState(false);

  // ── Persistence ──
  useEffect(() => { localStorage.setItem(BOX_KEY, JSON.stringify(boxes)); }, [boxes]);
  useEffect(() => { localStorage.setItem(TIER_KEY, tier); }, [tier]);
  useEffect(() => { localStorage.setItem(LOG_KEY, JSON.stringify(logs)); }, [logs]);

  // ── Derived ──
  const activePadding =
    tier === 'custom'
      ? (parseFloat(customPad) >= 0 ? parseFloat(customPad) : 0)
      : PADDING_MAP[tier];

  const il = parseFloat(itemL), iw = parseFloat(itemW), ih = parseFloat(itemH);
  const hasDims = il > 0 && iw > 0 && ih > 0;
  const paddedPreview = hasDims
    ? `${(il + 2 * activePadding).toFixed(1)}" × ${(iw + 2 * activePadding).toFixed(1)}" × ${(ih + 2 * activePadding).toFixed(1)}"`
    : null;

  const selectedBox = pending ? boxes.find(b => b.id === pending.selectedBoxId) ?? null : null;
  const totalInventoryValue = boxes.reduce((sum, b) => sum + (b.cost ?? 0) * b.quantity, 0);
  const totalShipped = logs.reduce((sum, l) => sum + l.cost, 0);

  // ── Handlers ──

  function handleAddBox() {
    setAddError('');
    const l = parseFloat(newL), w = parseFloat(newW), h = parseFloat(newH);
    const qty = parseInt(newQty, 10);
    const cost = newCost !== '' ? parseFloat(newCost) : undefined;

    if ([l, w, h].some(v => isNaN(v) || v <= 0)) {
      setAddError('All dimensions must be positive numbers.');
      return;
    }
    if (isNaN(qty) || qty <= 0) {
      setAddError('Quantity must be a positive integer.');
      return;
    }
    if (cost !== undefined && (isNaN(cost) || cost < 0)) {
      setAddError('Cost must be 0 or greater.');
      return;
    }
    setBoxes(prev => [...prev, { id: uid(), l, w, h, quantity: qty, cost }]);
    setNewL(''); setNewW(''); setNewH(''); setNewQty('1'); setNewCost('');
  }

  function handleDelete(id: string) {
    setBoxes(prev => prev.filter(b => b.id !== id));
    setResults(prev => prev.filter(r => r.box.id !== id));
    if (pending?.selectedBoxId === id) setPending(null);
  }

  function handleFind() {
    setFindError('');
    setSearched(false);
    setPending(null);

    const l = parseFloat(itemL), w = parseFloat(itemW), h = parseFloat(itemH);
    if ([l, w, h].some(v => isNaN(v) || v <= 0)) {
      setFindError('Item dimensions must be positive numbers.');
      return;
    }
    const padding = tier === 'custom' ? parseFloat(customPad) : PADDING_MAP[tier];
    if (isNaN(padding) || padding < 0) {
      setFindError('Custom padding must be 0 or greater.');
      return;
    }
    if (boxes.filter(b => b.quantity > 0).length === 0) {
      setFindError('Add at least one box with stock to your inventory first.');
      return;
    }
    const matched = matchBoxes(l, w, h, padding, boxes);
    setResults(matched);
    setSearched(true);
  }

  function handleStartComplete(boxId: string) {
    const l = parseFloat(itemL), w = parseFloat(itemW), h = parseFloat(itemH);
    const padding = tier === 'custom' ? parseFloat(customPad) : PADDING_MAP[tier];
    setPending({ results, itemL: l, itemW: w, itemH: h, tier, padding, selectedBoxId: boxId, notes: '' });
    setCompleteError('');
  }

  function handleConfirmShipment() {
    if (!pending) return;
    setCompleteError('');
    const box = boxes.find(b => b.id === pending.selectedBoxId);
    if (!box) { setCompleteError('Selected box not found.'); return; }
    if (box.quantity <= 0) { setCompleteError('That box is out of stock.'); return; }

    setBoxes(prev => prev.map(b => b.id === box.id ? { ...b, quantity: b.quantity - 1 } : b));
    const log: ShipmentLog = {
      id: uid(),
      timestamp: Date.now(),
      itemL: pending.itemL, itemW: pending.itemW, itemH: pending.itemH,
      tier: pending.tier, padding: pending.padding,
      boxUsed: { ...box },
      cost: box.cost ?? 0,
      notes: pending.notes,
    };
    setLogs(prev => [log, ...prev]);
    setPending(null);
    setResults([]);
    setSearched(false);
    setItemL(''); setItemW(''); setItemH('');
    setShowHistory(true);
  }

  // ── Render ──

  return (
    <div className="app">

      {/* ── Header ── */}
      <header className="app-header">
        <div className="header-brand">
          <span className="header-icon">📦</span>
          <h1>Boxmatch</h1>
        </div>
        <p className="header-sub">Match items to boxes · track usage · manage costs</p>
      </header>

      {/* ── Main Grid ── */}
      <div className="main-grid">

        {/* ═══ LEFT: Inventory ═══ */}
        <section className="panel">

          <div className="panel-head">
            <h2>Inventory</h2>
            {totalInventoryValue > 0 && (
              <span className="value-badge">${totalInventoryValue.toFixed(2)} on hand</span>
            )}
          </div>

          {/* Add box form */}
          <div className="card">
            <p className="card-label">Add Box</p>
            <div className="dim-grid">
              <div className="field">
                <label>L (in)</label>
                <input type="number" value={newL} onChange={e => setNewL(e.target.value)} placeholder="12" min="0.1" step="0.1" />
              </div>
              <div className="field">
                <label>W (in)</label>
                <input type="number" value={newW} onChange={e => setNewW(e.target.value)} placeholder="10" min="0.1" step="0.1" />
              </div>
              <div className="field">
                <label>H (in)</label>
                <input type="number" value={newH} onChange={e => setNewH(e.target.value)} placeholder="8" min="0.1" step="0.1" />
              </div>
            </div>
            <div className="two-col">
              <div className="field">
                <label>Qty</label>
                <input type="number" value={newQty} onChange={e => setNewQty(e.target.value)} placeholder="1" min="1" step="1" />
              </div>
              <div className="field">
                <label>Cost / box ($)</label>
                <input type="number" value={newCost} onChange={e => setNewCost(e.target.value)} placeholder="0.00" min="0" step="0.01" />
              </div>
            </div>
            {addError && <p className="field-error">{addError}</p>}
            <button className="btn btn-primary" onClick={handleAddBox}>Add Box</button>
          </div>

          {/* Box table */}
          <div className="card card-flush">
            {boxes.length === 0 ? (
              <p className="empty-msg">No boxes yet — add one above.</p>
            ) : (
              <table className="inv-table">
                <thead>
                  <tr>
                    <th>Size (L×W×H)</th>
                    <th>Qty</th>
                    <th>$/box</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {boxes.map(box => (
                    <tr key={box.id}>
                      <td className="size-cell">{box.l}×{box.w}×{box.h}"</td>
                      <td className={box.quantity === 0 ? 'qty-empty' : ''}>{box.quantity}</td>
                      <td className="cost-cell-sm">{box.cost != null ? `$${box.cost.toFixed(2)}` : '—'}</td>
                      <td>
                        <button className="btn-del" onClick={() => handleDelete(box.id)} title="Remove">✕</button>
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

          <div className="panel-head">
            <h2>Find a Box</h2>
          </div>

          {/* Find form */}
          <div className="card">
            <p className="card-label">Item Dimensions</p>
            <div className="dim-grid">
              <div className="field">
                <label>L (in)</label>
                <input type="number" value={itemL} onChange={e => setItemL(e.target.value)} placeholder="6" min="0.1" step="0.1" />
              </div>
              <div className="field">
                <label>W (in)</label>
                <input type="number" value={itemW} onChange={e => setItemW(e.target.value)} placeholder="4" min="0.1" step="0.1" />
              </div>
              <div className="field">
                <label>H (in)</label>
                <input type="number" value={itemH} onChange={e => setItemH(e.target.value)} placeholder="3" min="0.1" step="0.1" />
              </div>
            </div>

            <p className="card-label" style={{ marginTop: '0.75rem' }}>Fragility</p>
            <div className="frag-tabs">
              {(['basic', 'standard', 'fragile', 'custom'] as FragilityTier[]).map(t => (
                <button
                  key={t}
                  className={`frag-tab${tier === t ? ' active' : ''}`}
                  onClick={() => setTier(t)}
                >
                  {t === 'basic' ? 'Basic +1"'
                    : t === 'standard' ? 'Std +2"'
                    : t === 'fragile' ? 'Fragile +4"'
                    : 'Custom'}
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

            {findError && <p className="field-error">{findError}</p>}
            <button className="btn btn-primary" onClick={handleFind} style={{ marginTop: '0.75rem' }}>Find Box</button>
          </div>

          {/* Results */}
          {searched && (
            <div className="card">
              <p className="card-label">
                {results.length === 0 ? 'No matches' : `${results.length} match${results.length > 1 ? 'es' : ''} found`}
              </p>
              {results.length === 0 ? (
                <p className="empty-msg">No box fits this item with the selected padding. Try adding larger boxes or reducing padding.</p>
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
                          {r.box.cost != null && (
                            <><span className="dot">·</span><span>${r.box.cost.toFixed(2)}/box</span></>
                          )}
                        </div>
                      </div>
                      <button
                        className={`btn btn-use${pending?.selectedBoxId === r.box.id ? ' btn-use-active' : ''}`}
                        onClick={() => handleStartComplete(r.box.id)}
                        disabled={r.box.quantity === 0}
                      >
                        {pending?.selectedBoxId === r.box.id ? '✓ Selected' : 'Use Box'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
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
                      {r.box.cost != null ? ` — $${r.box.cost.toFixed(2)}` : ''}
                      {r.bestMatch ? ' ★' : ''}
                    </option>
                  ))}
                </select>

                {selectedBox?.cost != null && (
                  <>
                    <span className="summary-key">Cost</span>
                    <span className="cost-highlight">${selectedBox.cost.toFixed(2)}</span>
                  </>
                )}
              </div>

              <div className="field" style={{ marginTop: '0.75rem' }}>
                <label>Notes (optional)</label>
                <input
                  type="text"
                  value={pending.notes}
                  onChange={e => setPending(p => p ? { ...p, notes: e.target.value } : p)}
                  placeholder="e.g. order #1234, fragile glass..."
                />
              </div>

              {completeError && <p className="field-error">{completeError}</p>}

              <div className="complete-actions">
                <button className="btn btn-confirm" onClick={handleConfirmShipment}>Confirm &amp; Deduct</button>
                <button className="btn btn-ghost" onClick={() => setPending(null)}>Cancel</button>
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
            {logs.length === 0 ? (
              <p className="empty-msg" style={{ padding: '1.25rem' }}>No shipments logged yet.</p>
            ) : (
              <table className="hist-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Item</th>
                    <th>Tier</th>
                    <th>Box Used</th>
                    <th>Cost</th>
                    <th>Notes</th>
                  </tr>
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
