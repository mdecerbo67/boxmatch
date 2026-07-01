export interface BoxSize {
  id: string;
  l: number;
  w: number;
  h: number;
  quantity: number;
}

export type FragilityTier = 'basic' | 'standard' | 'fragile' | 'custom';

export interface MatchResult {
  box: BoxSize;
  vWaste: number;
  bestMatch: boolean;
}
