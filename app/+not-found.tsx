import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { Link, Stack } from "expo-router";
import { Text, View } from "react-native";

export default function NotFoundScreen() {
  const { colors } = useThemeSettings();

  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          backgroundColor: colors.background,
        }}
      >
        <Text style={{ fontSize: 20, fontWeight: "700", color: colors.text }}>
          This screen doesn't exist.
        </Text>
        <Link href="/" style={{ marginTop: 16, paddingVertical: 12 }}>
          <Text style={{ fontSize: 14, color: colors.primary }}>Go to home screen!</Text>
        </Link>
      </View>
    </>
  );
}
