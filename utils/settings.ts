import AsyncStorage from "@react-native-async-storage/async-storage";

export const SETTINGS_KEY = "settings";

export interface AppSettings {
  profileName: string;
  darkMode: boolean;
  defaultReminder: number;
  dndGapThreshold: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  profileName: "",
  darkMode: false,
  defaultReminder: 10,
  dndGapThreshold: 15,
};

export async function getSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) return DEFAULT_SETTINGS;

  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      profileName: parsed.profileName ?? DEFAULT_SETTINGS.profileName,
      darkMode: parsed.darkMode ?? DEFAULT_SETTINGS.darkMode,
      defaultReminder: parsed.defaultReminder ?? DEFAULT_SETTINGS.defaultReminder,
      dndGapThreshold: parsed.dndGapThreshold ?? DEFAULT_SETTINGS.dndGapThreshold,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function setSettings(next: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}
