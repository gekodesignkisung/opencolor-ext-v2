import type { ColorEntry } from './types';

// Side Panel → Background → Content Script
export type MessageToContent =
  | { type: 'EXTRACT_COLORS' }
  | { type: 'HIGHLIGHT_COLOR'; hex: string }
  | { type: 'HIGHLIGHT_COLORS'; hexList: string[] }   // pick 모드: 요소의 모든 색상 동시 하이라이트
  | { type: 'CLEAR_HIGHLIGHT' }
  | { type: 'ENABLE_PICK_MODE' }
  | { type: 'DISABLE_PICK_MODE' }
  | { type: 'REPLACE_COLOR'; from: string; to: string }
  | { type: 'REPLACE_COLORS_BATCH'; pairs: Array<{ from: string; to: string }> }
  | { type: 'RESET_ALL' }
  | { type: 'RELOAD_TAB' }
  | { type: 'HIDE_PAGE_PICKER' };

// Content Script → Background (direct — stylesheet fetch 우회용)
export type MessageToBackground =
  | { type: 'FETCH_STYLESHEET'; url: string };

// Content Script → Side Panel (via background)
export type MessageFromContent =
  | { type: 'COLORS_EXTRACTED'; colors: ColorEntry[] }
  | { type: 'ELEMENT_PICKED'; elementId: string; hexList: string[]; subtreeIds: string[] }
  | { type: 'COLOR_CHANGED'; from: string; to: string }
  | { type: 'OPEN_PICKER'; fromHex: string }
  | { type: 'CLOSE_CARD_PICKER' };
