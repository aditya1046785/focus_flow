import { AppSettings, DEFAULT_SETTINGS, getSettings, setSettings } from "@/utils/settings";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

export type ThemeColors = {
  background: string;
  card: string;
  mutedCard: string;
  text: string;
  textSecondary: string;
  border: string;
  overlay: string;
  inputBg: string;
  primary: string;
};

type ThemeSettingsContextValue = {
  settings: AppSettings;
  loading: boolean;
  colors: ThemeColors;
  isDark: boolean;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
};

const LIGHT: ThemeColors = {
  background: "#FFFFFF",
  card: "#FFFFFF",
  mutedCard: "#F9FAFB",
  text: "#1F2937",
  textSecondary: "#6B7280",
  border: "#E5E7EB",
  overlay: "rgba(0,0,0,0.38)",
  inputBg: "#F9FAFB",
  primary: "#6366F1",
};

const DARK: ThemeColors = {
  background: "#111827",
  card: "#1F2937",
  mutedCard: "#111827",
  text: "#F9FAFB",
  textSecondary: "#9CA3AF",
  border: "#374151",
  overlay: "rgba(0,0,0,0.55)",
  inputBg: "#0F172A",
  primary: "#818CF8",
};

const ThemeSettingsContext = createContext<ThemeSettingsContextValue | undefined>(undefined);

export function ThemeSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setState] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const loaded = await getSettings();
      setState(loaded);
      setLoading(false);
    })();
  }, []);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setState(next);
    await setSettings(next);
  };

  const value = useMemo<ThemeSettingsContextValue>(() => {
    const isDark = settings.darkMode;
    return {
      settings,
      loading,
      isDark,
      colors: isDark ? DARK : LIGHT,
      updateSettings,
    };
  }, [settings, loading]);

  return (
    <ThemeSettingsContext.Provider value={value}>
      {children}
    </ThemeSettingsContext.Provider>
  );
}

export function useThemeSettings() {
  const context = useContext(ThemeSettingsContext);
  if (!context) {
    throw new Error("useThemeSettings must be used within ThemeSettingsProvider");
  }
  return context;
}
