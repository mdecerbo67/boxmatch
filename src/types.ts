export interface BoxSize {
  id: string;
  l: number;
  w: number;
  h: number;
  quantity: number;
  cost?: number; // cost per box, optional
}

export type FragilityTier = 'basic' | 'standard' | 'fragile' | 'custom';

export interface MatchResult {
  box: BoxSize;
  vWaste: number;
  bestMatch: boolean;
}

export interface ShipmentLog {
  id: string;
  timestamp: number;
  itemL: number;
  itemW: number;
  itemH: number;
  tier: FragilityTier;
  padding: number;
  boxUsed: BoxSize; // snapshot at time of use
  cost: number;
  notes: string;
}
