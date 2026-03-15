import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { DEFAULT_SETTINGS, SETTINGS_KEY } from "@/utils/settings";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    SafeAreaView,
    ScrollView,
    Share,
    StatusBar,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

const REMINDER_OPTIONS = [5, 10, 15, 30, 60];

export default function SettingsScreen() {
  const { settings, updateSettings, isDark, colors } = useThemeSettings();
  const [tasksCount, setTasksCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setLoading(true);
        const raw = await AsyncStorage.getItem("tasks");
        const parsed = raw ? JSON.parse(raw) : [];
        setTasksCount(parsed.length);
        setLoading(false);
      })();
    }, [])
  );

  const statusBarStyle = isDark ? "light-content" : "dark-content";

  const dndGapInput = useMemo(() => String(settings.dndGapThreshold), [settings.dndGapThreshold]);

  const onUpdateGap = (value: string) => {
    const parsed = Number(value.replace(/[^0-9]/g, ""));
    const safeValue = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SETTINGS.dndGapThreshold;
    updateSettings({ dndGapThreshold: safeValue });
  };

  const exportTasks = async () => {
    const raw = await AsyncStorage.getItem("tasks");
    const payload = raw ? JSON.parse(raw) : [];
    await Share.share({
      title: "FocusFlow Tasks Export",
      message: JSON.stringify(payload, null, 2),
    });
  };

  const clearCompletedTasks = async () => {
    Alert.alert(
      "Clear Completed Tasks",
      "This removes one-time completed tasks and clears completed history for recurring tasks. Continue?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            const raw = await AsyncStorage.getItem("tasks");
            const tasks = raw ? JSON.parse(raw) : [];
            const updated = tasks
              .filter((task: any) => !(task.repeat === "none" && task.status === "completed"))
              .map((task: any) =>
                task.repeat === "none"
                  ? task
                  : {
                      ...task,
                      completedDates: [],
                    }
              );
            await AsyncStorage.setItem("tasks", JSON.stringify(updated));
            setTasksCount(updated.length);
          },
        },
      ]
    );
  };

  const resetAllData = async () => {
    Alert.alert(
      "Reset All Data",
      "This will remove all tasks and reset all settings. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await AsyncStorage.multiRemove(["tasks", SETTINGS_KEY]);
            await updateSettings(DEFAULT_SETTINGS);
            setTasksCount(0);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar barStyle={statusBarStyle} backgroundColor={colors.background} />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.5 }}>
          Settings
        </Text>

        {loading ? (
          <View style={{ minHeight: 240, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <>
        <SectionCard title="Profile" colors={colors}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 8 }}>
            NAME
          </Text>
          <TextInput
            value={settings.profileName}
            onChangeText={(value) => updateSettings({ profileName: value })}
            placeholder="Your name"
            placeholderTextColor={colors.textSecondary}
            style={{
              borderWidth: 1.5,
              borderColor: colors.border,
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              color: colors.text,
              backgroundColor: colors.inputBg,
              fontSize: 15,
            }}
          />
        </SectionCard>

        <SectionCard title="Preferences" colors={colors}>
          <Row label="Dark Mode" subLabel="Apply dark theme to all screens" colors={colors}>
            <Switch
              value={settings.darkMode}
              onValueChange={(v) => updateSettings({ darkMode: v })}
              trackColor={{ false: "#6B7280", true: "#A5B4FC" }}
              thumbColor={settings.darkMode ? colors.primary : "#FFFFFF"}
            />
          </Row>

          <View style={{ marginTop: 14 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 10 }}>
              Default Reminder Time
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {REMINDER_OPTIONS.map((min) => {
                const selected = settings.defaultReminder === min;
                return (
                  <TouchableOpacity
                    key={min}
                    onPress={() => updateSettings({ defaultReminder: min })}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1.5,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primary : colors.inputBg,
                    }}
                  >
                    <Text
                      style={{
                        fontWeight: "700",
                        fontSize: 12,
                        color: selected ? "#FFFFFF" : colors.textSecondary,
                      }}
                    >
                      {min} min
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ marginTop: 14 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 8 }}>
              DND Gap Threshold (minutes)
            </Text>
            <TextInput
              value={dndGapInput}
              onChangeText={onUpdateGap}
              keyboardType="number-pad"
              style={{
                borderWidth: 1.5,
                borderColor: colors.border,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                color: colors.text,
                backgroundColor: colors.inputBg,
                fontSize: 15,
              }}
            />
          </View>
        </SectionCard>

        <SectionCard title="Data" colors={colors}>
          <ActionButton label="Export Tasks as JSON" colors={colors} onPress={exportTasks} />
          <ActionButton label="Clear Completed Tasks" colors={colors} onPress={clearCompletedTasks} warning />
          <ActionButton label="Reset All Data" colors={colors} onPress={resetAllData} danger />
          <Text style={{ marginTop: 10, fontSize: 12, color: colors.textSecondary }}>
            Current task count: {tasksCount}
          </Text>
        </SectionCard>

        <SectionCard title="About" colors={colors}>
          <Text style={{ fontSize: 14, lineHeight: 22, color: colors.textSecondary }}>
            FocusFlow helps you plan your day, stay in focus mode, and build momentum with clear progress tracking.
          </Text>
          <Text style={{ marginTop: 10, fontSize: 12, color: colors.textSecondary }}>
            Version 1.0.0
          </Text>
        </SectionCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionCard({
  title,
  colors,
  children,
}: {
  title: string;
  colors: {
    card: string;
    border: string;
    text: string;
  };
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        marginTop: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: 14,
        paddingVertical: 14,
      }}
    >
      <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: 12 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({
  label,
  subLabel,
  colors,
  children,
}: {
  label: string;
  subLabel: string;
  colors: {
    text: string;
    textSecondary: string;
  };
  children: React.ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <View style={{ flex: 1, marginRight: 10 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>{label}</Text>
        <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{subLabel}</Text>
      </View>
      {children}
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  colors,
  warning,
  danger,
}: {
  label: string;
  onPress: () => void;
  colors: {
    inputBg: string;
    border: string;
    text: string;
  };
  warning?: boolean;
  danger?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        borderWidth: 1.5,
        borderColor: danger ? "#FCA5A5" : warning ? "#FCD34D" : colors.border,
        backgroundColor: danger ? "#FEF2F2" : warning ? "#FFFBEB" : colors.inputBg,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        marginBottom: 10,
      }}
    >
      <Text
        style={{
          fontSize: 14,
          fontWeight: "700",
          color: danger ? "#B91C1C" : warning ? "#B45309" : colors.text,
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
