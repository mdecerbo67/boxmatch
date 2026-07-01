import { useState, useEffect } from 'react';
import { BoxSize, FragilityTier, MatchResult } from './types';
import { matchBoxes } from './matchBoxes';

// ── Constants ──────────────────────────────────────────────────────────────

const PADDING_MAP: Record<Exclude<FragilityTier, 'custom'>, number> = {
  basic: 1,
  standard: 2,
  fragile: 4,
};

const BOX_KEY = 'boxmatch_boxes';
const TIER_KEY = 'boxmatch_tier';

// ── Helpers ────────────────────────────────────────────────────────────────

function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

function loadBoxes(): BoxSize[] {
  try {
    return JSON.parse(localStorage.getItem(BOX_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function loadTier(): FragilityTier {
  const stored = localStorage.getItem(TIER_KEY);
  if (stored === 'basic' || stored === 'standard' || stored === 'fragile' || stored === 'custom') {
    return stored;
  }
  return 'standard';
}

// ── Component ──────────────────────────────────────────────────────────────

export default function App() {
  // ── Box inventory ──
  const [boxes, setBoxes] = useState<BoxSize[]>(loadBoxes);
  const [newL, setNewL] = useState('');
  const [newW, setNewW] = useState('');
  const [newH, setNewH] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [addError, setAddError] = useState('');

  // ── Item / find form ──
  const [itemL, setItemL] = useState('');
  const [itemW, setItemW] = useState('');
  const [itemH, setItemH] = useState('');
  const [tier, setTier] = useState<FragilityTier>(loadTier);
  const [customPad, setCustomPad] = useState('0');
  const [findError, setFindError] = useState('');
  const [results, setResults] = useState<MatchResult[]>([]);
  const [searched, setSearched] = useState(false);

  // ── Persistence ──
  useEffect(() => {
    localStorage.setItem(BOX_KEY, JSON.stringify(boxes));
  }, [boxes]);

  useEffect(() => {
    localStorage.setItem(TIER_KEY, tier);
  }, [tier]);

  // ── Derived padding (for live preview) ──
  const activePadding =
    tier === 'custom' ? (parseFloat(customPad) >= 0 ? parseFloat(customPad) : 0) : PADDING_MAP[tier];

  // ── Handlers ──

  function handleAddBox() {
    setAddError('');
    const l = parseFloat(newL);
    const w = parseFloat(newW);
    const h = parseFloat(newH);
    const qty = parseInt(newQty, 10);

    if ([l, w, h].some((v) => isNaN(v) || v <= 0)) {
      setAddError('All dimensions must be positive numbers.');
      return;
    }
    if (isNaN(qty) || qty <= 0) {
      setAddError('Quantity must be a positive integer.');
      return;
    }
    setBoxes((prev) => [...prev, { id: uid(), l, w, h, quantity: qty }]);
    setNewL('');
    setNewW('');
    setNewH('');
    setNewQty('1');
  }

  function handleDelete(id: string) {
    setBoxes((prev) => prev.filter((b) => b.id !== id));
    // Clear stale results if the deleted box was in them
    setResults((prev) => prev.filter((r) => r.box.id !== id));
  }

  function handleFind() {
    setFindError('');
    setSearched(false);

    const l = parseFloat(itemL);
    const w = parseFloat(itemW);
    const h = parseFloat(itemH);

    if ([l, w, h].some((v) => isNaN(v) || v <= 0)) {
      setFindError('Item dimensions must be positive numbers.');
      return;
    }

    const padding =
      tier === 'custom' ? parseFloat(customPad) : PADDING_MAP[tier];

    if (isNaN(padding) || padding < 0) {
      setFindError('Custom padding must be 0 or greater.');
      return;
    }

    if (boxes.length === 0) {
      setFindError('Add at least one box to your inventory first.');
      return;
    }

    setResults(matchBoxes(l, w, h, padding, boxes));
    setSearched(true);
  }

  // ── Padded dimensions preview ──
  const il = parseFloat(itemL);
  const iw = parseFloat(itemW);
  const ih = parseFloat(itemH);
  const hasDims = il > 0 && iw > 0 && ih > 0;
  const paddedPreview = hasDims
    ? `${(il + 2 * activePadding).toFixed(1)}" × ${(iw + 2 * activePadding).toFixed(1)}" × ${(ih + 2 * activePadding).toFixed(1)}"`
    : '—';

  // ── Render ──
  return (
    <div className="app">
      <header className="app-header">
        <h1>📦 Boxmatch</h1>
        <p>Find the right box for your item — with padding.</p>
      </header>

      <div className="panels">
        {/* ── LEFT: Box Inventory ── */}
        <section className="panel">
          <h2>Box Inventory</h2>

          <div className="add-form">
            <h3>Add a Box</h3>
            <div className="form-row">
              <label>L (in)</label>
              <input
                type="number"
                value={newL}
                onChange={(e) => setNewL(e.target.value)}
                placeholder="e.g. 12"
                min="0.1"
                step="0.1"
              />
            </div>
            <div className="form-row">
              <label>W (in)</label>
              <input
                type="number"
                value={newW}
                onChange={(e) => setNewW(e.target.value)}
                placeholder="e.g. 10"
                min="0.1"
                step="0.1"
              />
            </div>
            <div className="form-row">
              <label>H (in)</label>
              <input
                type="number"
                value={newH}
                onChange={(e) => setNewH(e.target.value)}
                placeholder="e.g. 8"
                min="0.1"
                step="0.1"
              />
            </div>
            <div className="form-row">
              <label>Qty</label>
              <input
                type="number"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                placeholder="1"
                min="1"
                step="1"
              />
            </div>
            {addError && <p className="error">{addError}</p>}
            <button className="btn-primary" onClick={handleAddBox}>
              Add Box
            </button>
          </div>

          <div className="inventory">
            {boxes.length === 0 ? (
              <p className="empty">No boxes yet — add one above.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>L</th>
                    <th>W</th>
                    <th>H</th>
                    <th>Qty</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {boxes.map((box) => (
                    <tr key={box.id}>
                      <td>{box.l}"</td>
                      <td>{box.w}"</td>
                      <td>{box.h}"</td>
                      <td>{box.quantity}</td>
                      <td>
                        <button
                          className="btn-delete"
                          onClick={() => handleDelete(box.id)}
                          title="Remove this box"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* ── RIGHT: Matching Tool ── */}
        <section className="panel">
          <h2>Find a Box</h2>

          <div className="find-form">
            <h3>Item Dimensions</h3>
            <div className="form-row">
              <label>L (in)</label>
              <input
                type="number"
                value={itemL}
                onChange={(e) => setItemL(e.target.value)}
                placeholder="e.g. 6"
                min="0.1"
                step="0.1"
              />
            </div>
            <div className="form-row">
              <label>W (in)</label>
              <input
                type="number"
                value={itemW}
                onChange={(e) => setItemW(e.target.value)}
                placeholder="e.g. 4"
                min="0.1"
                step="0.1"
              />
            </div>
            <div className="form-row">
              <label>H (in)</label>
              <input
                type="number"
                value={itemH}
                onChange={(e) => setItemH(e.target.value)}
                placeholder="e.g. 3"
                min="0.1"
                step="0.1"
              />
            </div>

            <h3>Fragility Tier</h3>
            <div className="form-row">
              <label>Tier</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as FragilityTier)}
              >
                <option value="basic">Basic — 1" per side</option>
                <option value="standard">Standard — 2" per side</option>
                <option value="fragile">Fragile — 4" per side</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            {tier === 'custom' && (
              <div className="form-row">
                <label>Padding (in)</label>
                <input
                  type="number"
                  value={customPad}
                  onChange={(e) => setCustomPad(e.target.value)}
                  min="0"
                  step="0.5"
                />
              </div>
            )}

            <div className="padding-note">
              <span>Padding: <strong>{activePadding}"</strong> per side</span>
              {hasDims && (
                <span> → padded item: <strong>{paddedPreview}</strong></span>
              )}
            </div>

            {findError && <p className="error">{findError}</p>}

            <button className="btn-primary" onClick={handleFind}>
              Find Box
            </button>
          </div>

          {/* ── Results ── */}
          {searched && (
            <div className="results">
              <h3>
                {results.length === 0
                  ? 'No matches found'
                  : `${results.length} match${results.length > 1 ? 'es' : ''} found`}
              </h3>

              {results.length === 0 ? (
                <p className="empty">
                  No box in your inventory fits this item with the selected padding.
                  Try adding larger boxes or reducing the padding tier.
                </p>
              ) : (
                <ul className="result-list">
                  {results.map((r) => (
                    <li
                      key={r.box.id}
                      className={`result-item${r.bestMatch ? ' best' : ''}`}
                    >
                      <div className="result-size">
                        {r.box.l}" × {r.box.w}" × {r.box.h}"
                        {r.bestMatch && (
                          <span className="badge">Best Match</span>
                        )}
                      </div>
                      <div className="result-meta">
                        <span>Wasted volume: {r.vWaste.toFixed(1)} in³</span>
                        <span>Qty available: {r.box.quantity}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
