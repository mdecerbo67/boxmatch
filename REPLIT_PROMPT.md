# Boxmatch — Replit Build Prompt

Build a single-page React + TypeScript app called **Boxmatch** using Vite.
Bootstrap it with: `npm create vite@latest . -- --template react-ts`

---

## What it does

Users manage a personal inventory of box sizes and enter item dimensions to find
which box fits best with the least wasted space.

---

## File structure

```
boxmatch/
  index.html
  vite.config.ts
  tsconfig.json
  package.json
  src/
    main.tsx
    types.ts
    matchBoxes.ts
    App.tsx
    App.css
```

---

## Types — `src/types.ts`

```ts
export interface BoxSize {
  id: string;   // random uid
  l: number;
  w: number;
  h: number;
  quantity: number;
}

export type FragilityTier = 'basic' | 'standard' | 'fragile' | 'custom';

export interface MatchResult {
  box: BoxSize;
  vWaste: number;   // box volume minus padded item volume (in³)
  bestMatch: boolean;
}
```

---

## Matching logic — `src/matchBoxes.ts`

Pure function, no side effects.

```ts
export function matchBoxes(
  itemL: number, itemW: number, itemH: number,
  padding: number,
  boxes: BoxSize[]
): MatchResult[]
```

Steps:
1. Compute padded dimensions: `Lp = itemL + 2*padding`, same for W and H.
2. For each box where `quantity > 0`, try all **6 axis-aligned orientations**
   of the padded item (all permutations of [Lp, Wp, Hp]) and check if the
   box can contain any orientation: `box.L >= a && box.W >= b && box.H >= c`.
3. For each fitting box compute `vWaste = (box.L * box.W * box.H) - (Lp * Wp * Hp)`.
4. Sort results by `vWaste` ascending.
5. Set `bestMatch = true` on the first result only.
6. Return the sorted array.

---

## Fragility tiers

| Tier     | Padding per side |
|----------|-----------------|
| Basic    | 1 inch          |
| Standard | 2 inches        |
| Fragile  | 4 inches        |
| Custom   | user-entered, default 0, must be ≥ 0 |

---

## localStorage keys

- `boxmatch_boxes` — JSON array of BoxSize objects (persist on every change)
- `boxmatch_tier`  — last-used FragilityTier string (persist on every change)

No user accounts. No external APIs. No external database.

---

## UI — `src/App.tsx`

Two-panel layout (side by side on desktop, stacked on mobile via CSS grid).

### Left panel — Box Inventory

- Form to add a box: inputs for L, W, H, Qty (all positive numbers; qty must be integer ≥ 1).
- Show an inline error if validation fails.
- Table listing all boxes: columns L, W, H, Qty, and a delete (✕) button per row.
- Deleting a box removes it from state and clears it from any displayed results.

### Right panel — Find a Box

- Inputs for item L, W, H (positive numbers).
- Dropdown (`<select>`) for fragility tier:
  - `basic` → "Basic — 1″ per side"
  - `standard` → "Standard — 2″ per side"
  - `fragile` → "Fragile — 4″ per side"
  - `custom` → "Custom"
- When `custom` is selected, show a number input for padding (≥ 0, default 0).
- Live preview line (below tier inputs) showing: padding value and padded dimensions
  once item L/W/H are filled in. Example: `Padding: 2" per side → padded item: 10.0" × 8.0" × 7.0"`
- Inline error if validation fails.
- "Find Box" button triggers the match.

**Results (shown after clicking "Find Box"):**
- If 0 matches: "No matching boxes found" message with a helpful suggestion.
- If matches: an unordered list of result cards sorted by wasted volume ascending.
  - Each card shows: `L" × W" × H"` (box size), wasted volume (1 decimal, in³), qty available.
  - The first card gets a "Best Match" badge and a distinct background color.

---

## Validation rules

- Dimensions (box or item): must be a positive number (> 0). Show error, do not proceed.
- Quantity: must be a positive integer (≥ 1).
- Custom padding: must be ≥ 0.
- If no boxes in inventory when "Find Box" is clicked: show error "Add at least one box to your inventory first."

---

## Styling — `src/App.css`

Simple, clean CSS (no external libraries). Requirements:
- Two-column grid layout for the two panels; single column on screens ≤ 680px.
- White cards with subtle box-shadow for panels.
- Blue primary button (`#4a90e2`) full-width within its form.
- Small red ✕ delete button per table row.
- Error messages in red with a left border accent.
- "Best Match" badge: small pill in blue on the result card.
- Best-match result card has a light blue background and blue border.

---

## Dependencies

```json
{
  "dependencies": { "react": "^18.2.0", "react-dom": "^18.2.0" },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.0.0",
    "typescript": "^5.0.0",
    "vite": "^5.0.0"
  }
}
```

No other libraries. No routing. No authentication.

---

## Run instructions

```
npm install
npm run dev
```
