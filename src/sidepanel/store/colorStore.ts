import { create } from 'zustand';
import type { ColorEntry, Mode } from '../../shared/types';

interface ColorState {
  colors: ColorEntry[];
  selectedKey: string | null; // hex (카드 key)
  pickerKey: string | null;   // 이 key를 가진 카드의 피커를 자동으로 열기
  pickedKeys: string[];       // pick 모드에서 클릭한 요소의 전체 색상 키 목록
  mode: Mode;
  isLoading: boolean;

  // setColors: 쫐여 시 initialHex 세팅 (reset 기준점)
  setColors: (colors: ColorEntry[]) => void;
  setSelectedKey: (key: string | null) => void;
  setPickerKey: (key: string | null) => void;
  setPickedKeys: (keys: string[]) => void;
  setMode: (mode: Mode) => void;
  setLoading: (loading: boolean) => void;
  setIsDarkMode: (v: boolean) => void;
  updateColorHex: (oldHex: string, newHex: string) => void;
  resetAllToInitial: () => void;
}

export const useColorStore = create<ColorState>((set) => ({
  colors: [],
  selectedKey: null,
  pickerKey: null,
  pickedKeys: [],
  mode: 'view',
  isLoading: false,
  isDarkMode: false,

  // setColors: 쫐여 시 initialHex 세팅 (reset 기준점)
  setColors: (colors) =>
    set({
      colors: colors.map((c) => ({ ...c, initialHex: c.initialHex ?? c.hex })),
      pickedKeys: [],
    }),
  setSelectedKey: (key) => set({ selectedKey: key }),
  setPickerKey: (key) => set({ pickerKey: key }),
  setPickedKeys: (keys) => set({ pickedKeys: keys }),
  setMode: (mode) => set((state) => ({
    mode,
    pickedKeys: mode === 'view' ? [] : state.pickedKeys, // view로 돌아올 때만 초기화
  })),
  setLoading: (loading) => set({ isLoading: loading }),
  setIsDarkMode: (v) => set({ isDarkMode: v }),
  resetAllToInitial: () => {
    set((state) => ({
      colors: state.colors.map((c) =>
        c.hex !== c.initialHex ? { ...c, hex: c.initialHex!, key: c.initialHex! } : c
      ),
      selectedKey: null,
    }));
  },
  updateColorHex: (oldHex, newHex) =>
    set((state) => {
      const mapped = state.colors.map((c) =>
        c.hex === oldHex
          ? { ...c, hex: newHex, key: newHex }
          // initialHex는 수정하지 않음 — 원본값 유지
          : c
      );

      // reset 등으로 hex가 기존 카드와 충돌할 때 중복 카드를 합침
      const merged: typeof mapped = [];
      const indexMap = new Map<string, number>();
      for (const card of mapped) {
        const i = indexMap.get(card.key);
        if (i !== undefined) {
          const base = merged[i];
          base.count += card.count;
          base.usages = [...base.usages, ...card.usages];
          for (const t of card.usageTypes)       if (!base.usageTypes.includes(t))       base.usageTypes.push(t);
          for (const s of card.sources)          if (!base.sources.includes(s))          base.sources.push(s);
          for (const v of card.cssVarNames)      if (!base.cssVarNames.includes(v))      base.cssVarNames.push(v);
          for (const t of card.tailwindClasses)  if (!base.tailwindClasses.includes(t))  base.tailwindClasses.push(t);
          for (const t of card.selectorClasses)  if (!base.selectorClasses.includes(t))  base.selectorClasses.push(t);
        } else {
          indexMap.set(card.key, merged.length);
          merged.push({ ...card });
        }
      }

      const newPickedKeys = state.pickedKeys.map((k) =>
        k === oldHex ? newHex : k
      );
      return {
        colors: merged,
        pickedKeys: newPickedKeys,
        selectedKey: state.selectedKey === oldHex ? newHex : state.selectedKey,
      };
    }),
}));
