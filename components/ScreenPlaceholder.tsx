import Colors from "@/constants/Colors";
import { Text, View, useColorScheme } from "react-native";

interface ScreenPlaceholderProps {
  icon: string;
  title: string;
  subtitle: string;
  badge?: string;
}

export function ScreenPlaceholder({
  icon,
  title,
  subtitle,
  badge,
}: ScreenPlaceholderProps) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const palette = Colors[scheme];

  return (
    <View
      className="flex-1 justify-center px-6"
      style={{ backgroundColor: palette.background }}
    >
      <View
        style={{
          position: "absolute",
          top: -80,
          right: -60,
          width: 220,
          height: 220,
          borderRadius: 999,
          backgroundColor: "rgba(99,102,241,0.16)",
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: -100,
          left: -60,
          width: 240,
          height: 240,
          borderRadius: 999,
          backgroundColor: "rgba(14,165,233,0.14)",
        }}
      />

      <View
        className="rounded-3xl p-6"
        style={{
          backgroundColor: palette.card,
          borderWidth: 1,
          borderColor: palette.border,
        }}
      >
        <View className="mb-4 h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15">
          <Text className="text-3xl">{icon}</Text>
        </View>

        <Text
          className="text-4xl font-bold"
          style={{ color: palette.text, fontFamily: "SpaceMono" }}
        >
          {title}
        </Text>

        <Text className="mt-3 text-base leading-6" style={{ color: palette.textSecondary }}>
          {subtitle}
        </Text>

        <View className="mt-6 flex-row items-center justify-between rounded-2xl bg-indigo-500/10 p-4">
          <Text className="text-sm font-semibold text-indigo-600">FocusFlow Preview</Text>
          <Text className="text-xs text-indigo-600">{badge ?? "Coming soon"}</Text>
        </View>
      </View>

      <Text className="mt-4 text-center text-xs" style={{ color: palette.textSecondary }}>
        Design pass complete. Functionality remains unchanged.
      </Text>
    </View>
  );
}
