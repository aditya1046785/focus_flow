import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { Task } from "@/types";
import {
  cancelTaskNotifications,
  scheduleTaskNotifications,
} from "@/utils/notifications";
import { taskOccursOnDate } from "@/utils/recurrence";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const PRIMARY = "#6366F1";

// ── helpers ───────────────────────────────────────────────────────────────────
function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function toDateStr(d: Date): string {
  // local YYYY-MM-DD
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toTimeStr(d: Date): string {
  return (
    d.getHours().toString().padStart(2, "0") +
    ":" +
    d.getMinutes().toString().padStart(2, "0")
  );
}

function formatDisplayDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDisplayTime(d: Date): string {
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function durationLabel(start: Date, end: Date): string | null {
  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return null;
  const totalMins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// ── constants ─────────────────────────────────────────────────────────────────
const CATEGORIES = [
  { label: "Work", emoji: "💼", color: "#3B82F6" },
  { label: "Personal", emoji: "🏠", color: "#10B981" },
  { label: "Health", emoji: "💪", color: "#EF4444" },
  { label: "Study", emoji: "📚", color: "#8B5CF6" },
  { label: "Errands", emoji: "🛒", color: "#F59E0B" },
];

const PRIORITIES = [
  { key: "low", label: "Low", emoji: "🟢", bg: "#DCFCE7", text: "#16A34A" },
  { key: "medium", label: "Medium", emoji: "🟡", bg: "#FEF9C3", text: "#CA8A04" },
  { key: "high", label: "High", emoji: "🔴", bg: "#FEE2E2", text: "#DC2626" },
] as const;

const REMINDERS = [5, 10, 15, 30];
const REPEAT_OPTIONS = [
  { key: "none", label: "None" },
  { key: "daily", label: "Daily" },
  { key: "weekdays", label: "Weekdays" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
] as const;

type Category = (typeof CATEGORIES)[number];
type RepeatOption = Task["repeat"];

// ── component ─────────────────────────────────────────────────────────────────
export default function AddTaskScreen() {
  const router = useRouter();
  const { settings, colors, isDark } = useThemeSettings();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(id);

  // ── form state ──
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const todayMidnight = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  };
  const [date, setDate] = useState(todayMidnight);

  const defaultStart = () => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return d;
  };
  const [startTime, setStartTime] = useState(defaultStart);
  const [endTime, setEndTime] = useState(() => {
    const d = defaultStart();
    d.setHours(d.getHours() + 1);
    return d;
  });

  const [category, setCategory] = useState<Category>(CATEGORIES[0]);
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [reminders, setReminders] = useState<number[]>([settings.defaultReminder]);
  const [autoDND, setAutoDND] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [repeat, setRepeat] = useState<RepeatOption>("none");

  // ── picker visibility ──
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [saving, setSaving] = useState(false);

  // ── load existing task in edit mode ──
  useEffect(() => {
    if (!id) return;
    (async () => {
      const raw = await AsyncStorage.getItem("tasks");
      const tasks: ReturnType<typeof buildTask>[] = raw ? JSON.parse(raw) : [];
      const task = tasks.find((t) => t.id === id);
      if (!task) return;

      setTitle(task.title);
      setDescription(task.description);

      // date
      const [y, mo, d] = task.date.split("-").map(Number);
      const parsedDate = new Date(y, mo - 1, d);
      setDate(parsedDate);

      // startTime
      const [sh, sm] = task.startTime.split(":").map(Number);
      const parsedStart = new Date();
      parsedStart.setHours(sh, sm, 0, 0);
      setStartTime(parsedStart);

      // endTime
      const [eh, em] = task.endTime.split(":").map(Number);
      const parsedEnd = new Date();
      parsedEnd.setHours(eh, em, 0, 0);
      setEndTime(parsedEnd);

      const cat = CATEGORIES.find((c) => c.label === task.category) ?? CATEGORIES[0];
      setCategory(cat);
      setPriority(task.priority);
      setReminders(task.reminderBefore);
      setAutoDND(task.autoDND);
      setFocusMode(task.focusMode ?? false);
      setRepeat(task.repeat ?? "none");
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!isEdit) {
      setReminders([settings.defaultReminder]);
    }
  }, [isEdit, settings.defaultReminder]);

  // ── derived ──
  const endBeforeStart = endTime.getTime() <= startTime.getTime();
  const duration = durationLabel(startTime, endTime);

  // ── helpers ──
  const toggleReminder = (val: number) =>
    setReminders((prev) =>
      prev.includes(val) ? prev.filter((r) => r !== val) : [...prev, val]
    );

  const setDateOffset = (offset: number) => {
    const d = todayMidnight();
    d.setDate(d.getDate() + offset);
    setDate(d);
  };

  // ── save / update ──
  const buildTask = (existingId?: string, existingMeta?: Record<string, unknown>) => ({
    id: existingId ?? uid(),
    title: title.trim(),
    description: description.trim(),
    date: toDateStr(date),
    startTime: toTimeStr(startTime),
    endTime: toTimeStr(endTime),
    category: category.label,
    categoryColor: category.color,
    priority,
    reminderBefore: reminders,
    autoDND,
    focusMode,
    status: (existingMeta?.status ?? "upcoming") as "upcoming" | "in-progress" | "completed" | "missed",
    repeat,
    completedDates: (existingMeta?.completedDates ?? []) as string[],
    createdAt: (existingMeta?.createdAt ?? new Date().toISOString()) as string,
  });

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert("Missing title", "Please enter a task title.");
      return;
    }
    if (endBeforeStart) {
      Alert.alert("Invalid time", "End time must be after start time.");
      return;
    }

    const raw = await AsyncStorage.getItem("tasks");
    const existing: Task[] = raw ? JSON.parse(raw) : [];

    const selectedDateStr = toDateStr(date);
    const nextStartMin = toMinutes(toTimeStr(startTime));
    const nextEndMin = toMinutes(toTimeStr(endTime));

    const overlapTask = existing.find((task) => {
      if (isEdit && id && task.id === id) return false;
      if (!taskOccursOnDate(task, selectedDateStr)) return false;
      const startMin = toMinutes(task.startTime);
      const endMin = toMinutes(task.endTime);
      return nextStartMin < endMin && nextEndMin > startMin;
    });

    if (overlapTask) {
      Alert.alert(
        "Overlap warning",
        `Overlaps with "${overlapTask.title}" (${overlapTask.startTime}-${overlapTask.endTime}). Save anyway?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Save anyway",
            onPress: () => {
              void performSave(existing);
            },
          },
        ]
      );
      return;
    }

    await performSave(existing);
  };

  const performSave = async (existing: Task[]) => {
    setSaving(true);
    try {
      let updated: Task[];
      if (isEdit && id) {
        const old = existing.find((t) => t.id === id);

        if (old) await cancelTaskNotifications(old);

        const newTask = buildTask(id, old as unknown as Record<string, unknown>);
        const notifIds = await scheduleTaskNotifications(
          newTask as Task,
          existing.filter((t) => t.id !== id)
        );
        updated = existing.map((t) =>
          t.id === id ? { ...newTask, notificationIds: notifIds } : t
        );
      } else {
        const newTask = buildTask();
        const notifIds = await scheduleTaskNotifications(newTask as Task, existing);
        updated = [...existing, { ...newTask, notificationIds: notifIds }];
      }

      await AsyncStorage.setItem("tasks", JSON.stringify(updated));
      router.back();
    } catch {
      Alert.alert("Error", "Failed to save task. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={colors.background}
      />

      {/* ── Custom header ── */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          backgroundColor: colors.background,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            backgroundColor: colors.inputBg,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 20, color: colors.text }}>←</Text>
        </TouchableOpacity>

        <Text
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: 18,
            fontWeight: "700",
            color: colors.text,
          }}
        >
          {isEdit ? "Edit Task" : "New Task"}
        </Text>

        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          style={{
            backgroundColor: saving ? "#A5B4FC" : PRIMARY,
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderRadius: 10,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14 }}>
            {saving ? "…" : isEdit ? "Update" : "Save"}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── 1. Title ── */}
          <Section label="Task Title" required>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="What do you need to do?"
              placeholderTextColor="#D1D5DB"
              style={{
                fontSize: 22,
                fontWeight: "600",
                color: "#1F2937",
                paddingVertical: 12,
                borderBottomWidth: 2,
                borderBottomColor: title.trim() ? PRIMARY : "#E5E7EB",
              }}
              maxLength={120}
              returnKeyType="next"
            />
          </Section>

          {/* ── 2. Description ── */}
          <Section label="Description">
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Add details or notes..."
              placeholderTextColor="#D1D5DB"
              multiline
              style={{
                minHeight: 120,
                fontSize: 15,
                color: "#374151",
                lineHeight: 22,
                paddingVertical: 12,
                paddingHorizontal: 14,
                backgroundColor: "#F9FAFB",
                borderRadius: 12,
                borderWidth: 1,
                borderColor: "#E5E7EB",
                textAlignVertical: "top",
              }}
            />
          </Section>

          {/* ── 3. Date ── */}
          <Section label="Date">
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
              {(["Today", "Tomorrow"] as const).map((label, i) => {
                const d = todayMidnight();
                d.setDate(d.getDate() + i);
                const active = d.toDateString() === date.toDateString();
                return (
                  <TouchableOpacity
                    key={label}
                    onPress={() => setDateOffset(i)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 7,
                      borderRadius: 20,
                      backgroundColor: active ? PRIMARY : "#F3F4F6",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: active ? "#FFFFFF" : "#6B7280",
                      }}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => setShowDatePicker(true)}
              style={fieldStyle}
            >
              <Text style={{ fontSize: 15 }}>📅</Text>
              <Text
                style={{
                  flex: 1,
                  marginLeft: 10,
                  fontSize: 15,
                  color: "#1F2937",
                  fontWeight: "500",
                }}
              >
                {formatDisplayDate(date)}
              </Text>
              <Text style={{ fontSize: 16, color: "#9CA3AF" }}>›</Text>
            </TouchableOpacity>

            {showDatePicker && (
              <DateTimePicker
                value={date}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "calendar"}
                minimumDate={todayMidnight()}
                onChange={(e: DateTimePickerEvent, d?: Date) => {
                  if (Platform.OS === "android") {
                    setShowDatePicker(false);
                    if (e.type === "set" && d) setDate(d);
                  } else {
                    if (d) setDate(d);
                  }
                }}
              />
            )}
            {Platform.OS === "ios" && showDatePicker && (
              <TouchableOpacity
                onPress={() => setShowDatePicker(false)}
                style={{ alignSelf: "flex-end", marginTop: 4 }}
              >
                <Text style={{ color: PRIMARY, fontWeight: "600", fontSize: 14 }}>
                  Done
                </Text>
              </TouchableOpacity>
            )}
          </Section>

          {/* ── 4 & 5. Start / End Time ── */}
          <Section label="Time">
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={labelSmall}>Start</Text>
                <TouchableOpacity
                  onPress={() => setShowStartPicker(true)}
                  style={fieldStyle}
                >
                  <Text style={{ fontSize: 14 }}>🕐</Text>
                  <Text
                    style={{
                      marginLeft: 8,
                      fontSize: 14,
                      fontWeight: "600",
                      color: "#1F2937",
                    }}
                  >
                    {formatDisplayTime(startTime)}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={labelSmall}>End</Text>
                <TouchableOpacity
                  onPress={() => setShowEndPicker(true)}
                  style={[
                    fieldStyle,
                    { borderColor: endBeforeStart ? "#EF4444" : "#E5E7EB" },
                  ]}
                >
                  <Text style={{ fontSize: 14 }}>🕔</Text>
                  <Text
                    style={{
                      marginLeft: 8,
                      fontSize: 14,
                      fontWeight: "600",
                      color: endBeforeStart ? "#EF4444" : "#1F2937",
                    }}
                  >
                    {formatDisplayTime(endTime)}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {endBeforeStart ? (
              <Text style={{ marginTop: 6, fontSize: 12, color: "#EF4444" }}>
                ⚠ End time must be after start time
              </Text>
            ) : duration != null ? (
              <Text style={{ marginTop: 6, fontSize: 12, color: "#6B7280" }}>
                ⏱ Duration: ({duration})
              </Text>
            ) : null}

            {showStartPicker && (
              <DateTimePicker
                value={startTime}
                mode="time"
                display={Platform.OS === "ios" ? "spinner" : "clock"}
                onChange={(e: DateTimePickerEvent, d?: Date) => {
                  if (Platform.OS === "android") {
                    setShowStartPicker(false);
                    if (e.type === "set" && d) setStartTime(d);
                  } else {
                    if (d) setStartTime(d);
                  }
                }}
              />
            )}
            {Platform.OS === "ios" && showStartPicker && (
              <TouchableOpacity
                onPress={() => setShowStartPicker(false)}
                style={{ alignSelf: "flex-end", marginTop: 4 }}
              >
                <Text style={{ color: PRIMARY, fontWeight: "600", fontSize: 14 }}>
                  Done
                </Text>
              </TouchableOpacity>
            )}

            {showEndPicker && (
              <DateTimePicker
                value={endTime}
                mode="time"
                display={Platform.OS === "ios" ? "spinner" : "clock"}
                onChange={(e: DateTimePickerEvent, d?: Date) => {
                  if (Platform.OS === "android") {
                    setShowEndPicker(false);
                    if (e.type === "set" && d) setEndTime(d);
                  } else {
                    if (d) setEndTime(d);
                  }
                }}
              />
            )}
            {Platform.OS === "ios" && showEndPicker && (
              <TouchableOpacity
                onPress={() => setShowEndPicker(false)}
                style={{ alignSelf: "flex-end", marginTop: 4 }}
              >
                <Text style={{ color: PRIMARY, fontWeight: "600", fontSize: 14 }}>
                  Done
                </Text>
              </TouchableOpacity>
            )}
          </Section>

          {/* ── 6. Category ── */}
          <Section label="Category">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -4 }}
            >
              {CATEGORIES.map((cat) => {
                const sel = cat.label === category.label;
                return (
                  <TouchableOpacity
                    key={cat.label}
                    onPress={() => setCategory(cat)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      marginHorizontal: 4,
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 22,
                      backgroundColor: sel ? cat.color : "#F9FAFB",
                      borderWidth: 1.5,
                      borderColor: sel ? cat.color : "#E5E7EB",
                    }}
                  >
                    <Text style={{ fontSize: 16 }}>{cat.emoji}</Text>
                    <Text
                      style={{
                        marginLeft: 6,
                        fontSize: 13,
                        fontWeight: "600",
                        color: sel ? "#FFFFFF" : "#6B7280",
                      }}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Section>

          {/* ── 7. Priority ── */}
          <Section label="Priority">
            <View style={{ flexDirection: "row", gap: 10 }}>
              {PRIORITIES.map((p) => {
                const sel = p.key === priority;
                return (
                  <TouchableOpacity
                    key={p.key}
                    onPress={() => setPriority(p.key)}
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      paddingVertical: 10,
                      borderRadius: 12,
                      backgroundColor: sel ? p.bg : "#F9FAFB",
                      borderWidth: 1.5,
                      borderColor: sel ? p.text : "#E5E7EB",
                    }}
                  >
                    <Text style={{ fontSize: 16 }}>{p.emoji}</Text>
                    <Text
                      style={{
                        marginLeft: 5,
                        fontSize: 13,
                        fontWeight: "600",
                        color: sel ? p.text : "#9CA3AF",
                      }}
                    >
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Section>

          {/* ── 8. Reminder Before ── */}
          <Section label="Reminder Before">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {REMINDERS.map((min) => {
                const sel = reminders.includes(min);
                return (
                  <TouchableOpacity
                    key={min}
                    onPress={() => toggleReminder(min)}
                    style={{
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: 22,
                      backgroundColor: sel ? PRIMARY : "#F3F4F6",
                      borderWidth: 1.5,
                      borderColor: sel ? PRIMARY : "#E5E7EB",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: sel ? "#FFFFFF" : "#6B7280",
                      }}
                    >
                      {min} min
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Section>

          {/* ── 9. Repeat ── */}
          <Section label="Repeat">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {REPEAT_OPTIONS.map((option) => {
                const selected = repeat === option.key;
                return (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => setRepeat(option.key)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 22,
                      backgroundColor: selected ? PRIMARY : "#F3F4F6",
                      borderWidth: 1.5,
                      borderColor: selected ? PRIMARY : "#E5E7EB",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: selected ? "#FFFFFF" : "#6B7280",
                      }}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Section>

          {/* ── 10. Auto DND ── */}
          <Section label="">
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 16,
                paddingVertical: 14,
                borderRadius: 14,
                backgroundColor: autoDND
                  ? "rgba(99,102,241,0.06)"
                  : "#F9FAFB",
                borderWidth: 1.5,
                borderColor: autoDND
                  ? "rgba(99,102,241,0.25)"
                  : "#E5E7EB",
              }}
            >
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text
                  style={{ fontSize: 15, fontWeight: "600", color: "#1F2937" }}
                >
                  🔕 Auto DND during task
                </Text>
                <Text
                  style={{ fontSize: 12, color: "#9CA3AF", marginTop: 2 }}
                >
                  Silences notifications while task is active
                </Text>
              </View>
              <Switch
                value={autoDND}
                onValueChange={setAutoDND}
                trackColor={{ false: "#D1D5DB", true: "#A5B4FC" }}
                thumbColor={autoDND ? PRIMARY : "#FFFFFF"}
              />
            </View>

            {/* Focus Mode toggle */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 16,
                paddingVertical: 14,
                marginTop: 10,
                borderRadius: 14,
                backgroundColor: focusMode
                  ? "rgba(99,102,241,0.06)"
                  : "#F9FAFB",
                borderWidth: 1.5,
                borderColor: focusMode
                  ? "rgba(99,102,241,0.25)"
                  : "#E5E7EB",
              }}
            >
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text
                  style={{ fontSize: 15, fontWeight: "600", color: "#1F2937" }}
                >
                  🎯 Focus Mode
                </Text>
                <Text
                  style={{ fontSize: 12, color: "#9CA3AF", marginTop: 2 }}
                >
                  Show countdown timer while task is active
                </Text>
              </View>
              <Switch
                value={focusMode}
                onValueChange={setFocusMode}
                trackColor={{ false: "#D1D5DB", true: "#A5B4FC" }}
                thumbColor={focusMode ? PRIMARY : "#FFFFFF"}
              />
            </View>
          </Section>
        </ScrollView>

        {/* ── Bottom save button ── */}
        <View
          style={{
            paddingHorizontal: 20,
            paddingVertical: 16,
            backgroundColor: colors.background,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            style={{
              backgroundColor: saving ? "#A5B4FC" : PRIMARY,
              borderRadius: 16,
              paddingVertical: 16,
              alignItems: "center",
              shadowColor: PRIMARY,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.25,
              shadowRadius: 12,
              elevation: 8,
            }}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text
                style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "700" }}
              >
                {isEdit ? "Update Task" : "Save Task"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── shared sub-components & styles ────────────────────────────────────────────
function Section({
  label,
  children,
  required,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <View style={{ marginTop: 28 }}>
      {label ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: "700",
              color: "#9CA3AF",
              letterSpacing: 1,
              textTransform: "uppercase",
            }}
          >
            {label}
          </Text>
          {required && (
            <Text style={{ fontSize: 13, color: "#EF4444", marginLeft: 3 }}>
              *
            </Text>
          )}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const fieldStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  paddingHorizontal: 14,
  paddingVertical: 12,
  borderRadius: 12,
  backgroundColor: "#F9FAFB",
  borderWidth: 1.5,
  borderColor: "#E5E7EB",
};

const labelSmall = {
  fontSize: 12,
  fontWeight: "600" as const,
  color: "#9CA3AF",
  marginBottom: 6,
  letterSpacing: 0.4,
};
