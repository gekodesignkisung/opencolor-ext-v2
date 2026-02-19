import { create } from 'zustand';
import type { ColorEntry, Mode } from '../../shared/types';

interface ColorState {
  colors: ColorEntry[];
  selectedKey: string | null; // '${hex}:${usageType}'
  mode: Mode;
  isLoading: boolean;

  setColors: (colors: ColorEntry[]) => void;
  setSelectedKey: (key: string | null) => void;
  setMode: (mode: Mode) => void;
  setLoading: (loading: boolean) => void;
  updateColorHex: (oldHex: string, newHex: string) => void;
}

export const useColorStore = create<ColorState>((set) => ({
  colors: [],
  selectedKey: null,
  mode: 'view',
  isLoading: false,

  setColors: (colors) => set({ colors }),
  setSelectedKey: (key) => set({ selectedKey: key }),
  setMode: (mode) => set({ mode }),
  setLoading: (loading) => set({ isLoading: loading }),
  updateColorHex: (oldHex, newHex) =>
    set((state) => {
      const oldPrefix = `${oldHex}:`;
      return {
        colors: state.colors.map((c) =>
          c.hex === oldHex
            ? { ...c, hex: newHex, key: `${newHex}:${c.usageType}` }
            : c
        ),
        selectedKey: state.selectedKey?.startsWith(oldPrefix)
          ? `${newHex}:${state.selectedKey.slice(oldPrefix.length)}`
          : state.selectedKey,
      };
    }),
}));
