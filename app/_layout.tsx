import { ThemeSettingsProvider, useThemeSettings } from "@/contexts/ThemeSettingsContext";
import {
    configureNotifications,
    requestNotificationPermissions,
    setupAndroidChannel,
    updateTaskStatuses,
} from "@/utils/notifications";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { AppState, AppStateStatus } from "react-native";

import "../global.css";

export { ErrorBoundary } from "expo-router";

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

SplashScreen.preventAutoHideAsync();

// Configure notification presentation behaviour at module load time
configureNotifications();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
      // Request notification permission and set up Android channel
      requestNotificationPermissions();
      setupAndroidChannel();
    }
  }, [loaded]);

  // Auto-update task statuses every 60 s and whenever the app resumes
  useEffect(() => {
    updateTaskStatuses();
    const interval = setInterval(updateTaskStatuses, 60_000);
    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") updateTaskStatuses();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  if (!loaded) {
    return null;
  }

  return (
    <ThemeSettingsProvider>
      <RootNavigator />
    </ThemeSettingsProvider>
  );
}

function RootNavigator() {
  const { isDark } = useThemeSettings();

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ animation: "slide_from_right" }}>
        <Stack.Screen
          name="(tabs)"
          options={{ headerShown: false, animation: "fade" }}
        />
        <Stack.Screen
          name="add-task"
          options={{
            headerShown: false,
            presentation: "modal",
            animation: "slide_from_bottom",
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}
