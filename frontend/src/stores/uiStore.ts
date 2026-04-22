import { create } from 'zustand';

export type TabKey =
  | 'control'
  | 'mission'
  | 'calibration'
  | 'log'
  | 'simulation'
  | 'presets';

type UiState = {
  activeTab: TabKey;
  theme: 'dark' | 'light';
  setActiveTab: (k: TabKey) => void;
  toggleTheme: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  activeTab: 'control',
  theme: 'dark',
  setActiveTab: (k) => set({ activeTab: k }),
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'dark' ? 'light' : 'dark';
      const el = document.documentElement;
      if (next === 'dark') el.classList.add('dark');
      else el.classList.remove('dark');
      return { theme: next };
    }),
}));
