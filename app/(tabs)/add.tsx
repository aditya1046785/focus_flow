import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { Text, View } from "react-native";

export default function AddPlaceholder() {
  const { colors } = useThemeSettings();

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.background,
        paddingHorizontal: 24,
      }}
    >
      <View
        style={{
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          paddingHorizontal: 20,
          paddingVertical: 16,
        }}
      >
        <Text style={{ fontSize: 16, fontWeight: "700", color: colors.primary }}>
          Opening Add Task...
        </Text>
      </View>
    </View>
  );
}
