import type { ColorEntry } from './types';

// Side Panel → Background → Content Script
export type MessageToContent =
  | { type: 'EXTRACT_COLORS' }
  | { type: 'HIGHLIGHT_COLOR'; hex: string }
  | { type: 'CLEAR_HIGHLIGHT' }
  | { type: 'ENABLE_PICK_MODE' }
  | { type: 'DISABLE_PICK_MODE' }
  | { type: 'REPLACE_COLOR'; from: string; to: string };

// Content Script → Side Panel (via background)
export type MessageFromContent =
  | { type: 'COLORS_EXTRACTED'; colors: ColorEntry[] }
  | { type: 'ELEMENT_PICKED'; elementId: string; hexList: string[]; subtreeIds: string[] };
