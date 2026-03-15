import DNDBanner from "@/components/DNDBanner";
import FocusTimer from "@/components/FocusTimer";
import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { Task } from "@/types";
import { cancelTaskNotifications, updateTaskStatuses } from "@/utils/notifications";
import {
    VisibleTask,
    getTasksForDate,
    toggleTaskCompletionForDate,
} from "@/utils/recurrence";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    FlatList,
    Modal,
    Platform,
    RefreshControl,
    SafeAreaView,
    StatusBar,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View
} from "react-native";

// ── constants ─────────────────────────────────────────────────────────────────
const PRIMARY = "#6366F1";

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_FULL = [
  "Sunday", "Monday", "Tuesday", "Wednesday",
  "Thursday", "Friday", "Saturday",
];
const MONTH_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const PRIORITY_META: Record<
  Task["priority"],
  { label: string; color: string; bg: string }
> = {
  low:    { label: "Low",    color: "#16A34A", bg: "#DCFCE7" },
  medium: { label: "Medium", color: "#CA8A04", bg: "#FEF9C3" },
  high:   { label: "High",   color: "#DC2626", bg: "#FEE2E2" },
};

// ── helpers ───────────────────────────────────────────────────────────────────
function todayMidnight(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function buildWeek(anchor: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() - 3 + i);
    return { date: d, key: d.toDateString() };
  });
}

function formatHeaderDate(d: Date) {
  return `${DAY_FULL[d.getDay()]}, ${d.getDate()} ${MONTH_FULL[d.getMonth()]} ${d.getFullYear()}`;
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmt12(hhmm: string): string {
  const [hh, mm] = hhmm.split(":").map(Number);
  const ampm = hh >= 12 ? "PM" : "AM";
  const h = hh % 12 || 12;
  return `${h}:${mm.toString().padStart(2, "0")} ${ampm}`;
}

type DayItem = { date: Date; key: string };

// ─────────────────────────────────────────────────────────────────────────────
export default function TodayScreen() {
  const router = useRouter();
  const { settings, colors, isDark } = useThemeSettings();
  const today = todayMidnight();
  const [selected, setSelected] = useState(today);
  const week = buildWeek(today);

  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detailTask, setDetailTask] = useState<VisibleTask | null>(null);
  const sheetAnim = useRef(new Animated.Value(0)).current;

  // ── 1-second ticker for countdown ──
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // ── focus mode UI state ──
  const [focusMinimized, setFocusMinimized] = useState(false);
  const prevFocusTaskIdRef = useRef<string | null>(null);

  // ── DND-off toast ──
  const [dndOffToastVisible, setDndOffToastVisible] = useState(false);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const prevDndActiveRef = useRef(false);

  function triggerDndOffToast() {
    setDndOffToastVisible(true);
    Animated.sequence([
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.delay(2000),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start(() => setDndOffToastVisible(false));
  }

  // ── load tasks on focus ──
  const loadTasks = useCallback(async () => {
    await updateTaskStatuses();
    const raw = await AsyncStorage.getItem("tasks");
    setAllTasks(raw ? JSON.parse(raw) : []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setLoading(true);
        try {
          await loadTasks();
        } finally {
          setLoading(false);
        }
      })();
    }, [loadTasks])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadTasks();
    } finally {
      setRefreshing(false);
    }
  };

  // ── filter + sort for selected date ──
  const selStr = toDateStr(selected);
  const dayTasks = getTasksForDate(allTasks, selStr, now);

  const done = dayTasks.filter((t) => t.status === "completed").length;
  const left = dayTasks.length - done;

  // ── real-time active task detection (today only) ──
  const todayStr = toDateStr(today);
  const todayTasks = getTasksForDate(allTasks, todayStr, now);

  function taskMs(dateStr: string, timeStr: string): number {
    const [y, mo, d] = dateStr.split("-").map(Number);
    const [h, m] = timeStr.split(":").map(Number);
    return new Date(y, mo - 1, d, h, m, 0, 0).getTime();
  }

  const dndActiveTask: VisibleTask | null =
    todayTasks.find((t) => {
      if (t.status === "completed" || !t.autoDND) return false;
      return now >= taskMs(t.date, t.startTime) && now < taskMs(t.date, t.endTime);
    }) ?? null;

  // ── Smart Gap: upcoming DND task within 15 min ──
  let gapInfo: { nextTaskName: string; minutesUntil: number } | null = null;
  if (!dndActiveTask) {
    const upcoming = todayTasks
      .filter((t) => t.autoDND && t.status !== "completed")
      .map((t) => ({ t, startMs: taskMs(t.date, t.startTime) }))
      .filter(
        ({ startMs }) => startMs > now && startMs - now <= settings.dndGapThreshold * 60_000
      )
      .sort((a, b) => a.startMs - b.startMs)[0];
    if (upcoming) {
      const minutesUntil = Math.max(1, Math.ceil((upcoming.startMs - now) / 60_000));
      gapInfo = { nextTaskName: upcoming.t.title, minutesUntil };
    }
  }

  const focusTask: VisibleTask | null =
    todayTasks.find((t) => {
      if (t.status === "completed" || !t.focusMode) return false;
      return now >= taskMs(t.date, t.startTime) && now < taskMs(t.date, t.endTime);
    }) ?? null;

  // ── Reset minimized state when focus task changes ──
  useEffect(() => {
    if (focusTask?.id !== prevFocusTaskIdRef.current) {
      setFocusMinimized(false);
      prevFocusTaskIdRef.current = focusTask?.id ?? null;
    }
  }, [focusTask?.id]);

  // ── Toast: fire when DND goes from active → inactive ──
  useEffect(() => {
    const isActive = dndActiveTask !== null || gapInfo !== null;
    if (prevDndActiveRef.current && !isActive) {
      triggerDndOffToast();
    }
    prevDndActiveRef.current = isActive;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dndActiveTask?.id, gapInfo?.nextTaskName]);

  // ── helpers ──
  const isToday = (d: Date) => d.toDateString() === today.toDateString();
  const isSel   = (d: Date) => d.toDateString() === selected.toDateString();

  const persistTasks = async (updated: Task[]) => {
    setAllTasks(updated);
    await AsyncStorage.setItem("tasks", JSON.stringify(updated));
  };

  const toggleComplete = async (task: VisibleTask) => {
    await Haptics.notificationAsync(
      task.status === "completed"
        ? Haptics.NotificationFeedbackType.Warning
        : Haptics.NotificationFeedbackType.Success
    );
    const updated = toggleTaskCompletionForDate(allTasks, task);
    await persistTasks(updated);
    if (detailTask?.displayKey === task.displayKey) {
      const refreshed = getTasksForDate(updated, task.occurrenceDate, now).find(
        (t) => t.displayKey === task.displayKey
      );
      setDetailTask(refreshed ?? null);
    }
  };

  // Complete the focus-mode task early (from floating timer)
  const completeFocusTask = async () => {
    if (!focusTask) return;
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const updated = toggleTaskCompletionForDate(allTasks, focusTask);
    await persistTasks(updated);
  };

  const deleteTask = async (task: VisibleTask) => {
    Alert.alert(
      "Delete Task",
      `Delete "${task.title}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            closeSheet();
            await cancelTaskNotifications(task);
            const updated = allTasks.filter((t) => t.id !== task.sourceTaskId);
            await persistTasks(updated);
          },
        },
      ]
    );
  };

  // ── bottom sheet ──
  const openSheet = (task: VisibleTask) => {
    setDetailTask(task);
    Animated.spring(sheetAnim, {
      toValue: 1,
      useNativeDriver: Platform.OS !== "web",
      tension: 65,
      friction: 11,
    }).start();
  };

  const closeSheet = () => {
    Animated.timing(sheetAnim, {
      toValue: 0,
      duration: 220,
      useNativeDriver: Platform.OS !== "web",
    }).start(() => setDetailTask(null));
  };

  const sheetTranslate = sheetAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [600, 0],
  });

  // ── render day chip ──
  const renderDay = useCallback(
    ({ item }: { item: DayItem }) => {
      const sel = isSel(item.date);
      const tod = isToday(item.date);
      return (
        <TouchableOpacity
          onPress={() => setSelected(item.date)}
          activeOpacity={0.75}
          style={{
            width: 52,
            marginHorizontal: 5,
            borderRadius: 16,
            paddingVertical: 12,
            alignItems: "center",
            backgroundColor: sel ? PRIMARY : "#F9FAFB",
            borderWidth: sel ? 0 : 1.5,
            borderColor: sel ? "transparent" : tod ? PRIMARY : "#E5E7EB",
          }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: "700",
              letterSpacing: 0.4,
              color: sel ? "#C7D2FE" : "#9CA3AF",
            }}
          >
            {DAY_SHORT[item.date.getDay()]}
          </Text>
          <Text
            style={{
              marginTop: 4,
              fontSize: 18,
              fontWeight: "800",
              color: sel ? "#FFFFFF" : tod ? PRIMARY : "#1F2937",
            }}
          >
            {item.date.getDate()}
          </Text>
          {tod && (
            <View
              style={{
                marginTop: 4,
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: sel ? "#C7D2FE" : PRIMARY,
              }}
            />
          )}
        </TouchableOpacity>
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected]
  );

  // ── render task card ──
  const renderTask = ({ item }: { item: VisibleTask }) => {
    const done = item.status === "completed";
    const pm = PRIORITY_META[item.priority];
    return (
      <AnimatedPressCard onPress={() => openSheet(item)}>
        <View
          style={{
          flexDirection: "row",
          marginHorizontal: 20,
          marginBottom: 12,
          borderRadius: 16,
          backgroundColor: "#FFFFFF",
          borderWidth: 1,
          borderColor: "#F3F4F6",
          overflow: "hidden",
          shadowColor: "#0F172A",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
          elevation: 3,
          opacity: done ? 0.62 : 1,
          }}
        >
        {/* colour strip */}
        <View
          style={{
            width: 4,
            backgroundColor: item.categoryColor || PRIMARY,
          }}
        />

        {/* body */}
        <View style={{ flex: 1, padding: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
            <Text
              style={{
                flex: 1,
                fontSize: 15,
                fontWeight: "700",
                color: done ? "#9CA3AF" : "#1F2937",
                textDecorationLine: done ? "line-through" : "none",
              }}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {item.repeat !== "none" && (
              <Text style={{ marginLeft: 8, fontSize: 12, color: "#6B7280", fontWeight: "700" }}>
                🔁
              </Text>
            )}
          </View>

          <Text style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 8 }}>
            {fmt12(item.startTime)} – {fmt12(item.endTime)}
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {/* category chip */}
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 20,
                backgroundColor: item.categoryColor
                  ? item.categoryColor + "22"
                  : "#EEF2FF",
              }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "600",
                  color: item.categoryColor || PRIMARY,
                }}
              >
                {item.category}
              </Text>
            </View>

            {/* priority dot */}
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 20,
                backgroundColor: pm.bg,
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: pm.color,
                }}
              />
              <Text style={{ fontSize: 11, fontWeight: "600", color: pm.color }}>
                {pm.label}
              </Text>
            </View>
          </View>
        </View>

        {/* checkbox */}
        <TouchableOpacity
          onPress={() => toggleComplete(item)}
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
          style={{
            width: 52,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 12,
              borderWidth: 2,
              borderColor: done ? PRIMARY : "#D1D5DB",
              backgroundColor: done ? PRIMARY : "transparent",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {done && (
              <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}>
                ✓
              </Text>
            )}
          </View>
        </TouchableOpacity>
        </View>
      </AnimatedPressCard>
    );
  };

  // ── empty state ──
  const EmptyState = () => (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 36,
        paddingVertical: 60,
      }}
    >
      <View
        style={{
          width: 88,
          height: 88,
          borderRadius: 28,
          backgroundColor: "rgba(99,102,241,0.1)",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 24,
        }}
      >
        <Text style={{ fontSize: 44 }}>🚀</Text>
      </View>
      <Text style={{ fontSize: 20, fontWeight: "700", color: "#1F2937", textAlign: "center" }}>
        No tasks for today
      </Text>
      <Text
        style={{ marginTop: 10, fontSize: 14, lineHeight: 22, color: "#9CA3AF", textAlign: "center" }}
      >
        Tap <Text style={{ fontWeight: "700", color: PRIMARY }}>+</Text> to add
        your first task! 🎯
      </Text>
    </View>
  );

  // ── main render ───────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={colors.background}
      />

      {/* DND Banner */}
      <DNDBanner
        activeTaskName={dndActiveTask?.title ?? null}
        gapInfo={gapInfo}
      />

      {/* Header */}
      <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}>
        <Text
          style={{ fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.5 }}
        >
          FocusFlow
        </Text>
        <Text style={{ marginTop: 3, fontSize: 13, color: colors.textSecondary, fontWeight: "500" }}>
          {formatHeaderDate(selected)}
        </Text>
      </View>

      {/* ─── Date Selector strip ─────────────────────────── */}
      <View style={{ paddingVertical: 10 }}>
        <FlatList<DayItem>
          data={week}
          keyExtractor={(item) => item.key}
          renderItem={renderDay}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 14 }}
        />
      </View>

      {/* ─── Stats bar ───────────────────────────────────── */}
      {dayTasks.length > 0 && (
        <View
          style={{
            flexDirection: "row",
            marginHorizontal: 20,
            marginBottom: 12,
            padding: 14,
            borderRadius: 14,
            backgroundColor: "#F9FAFB",
            borderWidth: 1,
            borderColor: "#F3F4F6",
            gap: 16,
          }}
        >
          <StatPill label="Tasks" value={dayTasks.length} color="#6B7280" />
          <View style={{ width: 1, backgroundColor: "#E5E7EB" }} />
          <StatPill label="Done" value={done} color="#16A34A" />
          <View style={{ width: 1, backgroundColor: "#E5E7EB" }} />
          <StatPill label="Left" value={left} color={PRIMARY} />
        </View>
      )}

      {/* ─── Divider ─────────────────────────────────────── */}
      <View
        style={{
          height: 1,
          marginHorizontal: 20,
          marginBottom: 4,
          backgroundColor: "#F3F4F6",
        }}
      />

      {/* ─── Task list ───────────────────────────────────── */}
      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList<VisibleTask>
          data={dayTasks}
          keyExtractor={(t) => t.displayKey}
          renderItem={renderTask}
          ListEmptyComponent={<EmptyState />}
          contentContainerStyle={{ paddingTop: 12, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
        />
      )}

      {/* ─── FAB ─────────────────────────────────────────── */}
      <TouchableOpacity
        onPress={() => router.push("/add-task")}
        activeOpacity={0.85}
        style={{
          position: "absolute",
          right: 22,
          bottom: 26,
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: PRIMARY,
          alignItems: "center",
          justifyContent: "center",
          shadowColor: PRIMARY,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.38,
          shadowRadius: 16,
          elevation: 12,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontSize: 32, lineHeight: 36, fontWeight: "300" }}>
          +
        </Text>
      </TouchableOpacity>

      {/* Focus Mode Floating Timer */}
      {focusTask && (
        <FocusTimer
          task={focusTask}
          now={now}
          minimized={focusMinimized}
          onComplete={completeFocusTask}
          onMinimize={() => setFocusMinimized((v) => !v)}
        />
      )}

      {/* DND-off Toast */}
      {dndOffToastVisible && (
        <Animated.View
          style={{
            position: "absolute",
            bottom: Platform.OS === "ios" ? 110 : 90,
            alignSelf: "center",
            backgroundColor: "#1F2937",
            borderRadius: 22,
            paddingVertical: 10,
            paddingHorizontal: 20,
            opacity: toastOpacity,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.2,
            shadowRadius: 8,
            elevation: 10,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 13 }}>
            🔔 DND off
          </Text>
        </Animated.View>
      )}

      {/* ─── Task Detail Bottom Sheet ─────────────────────── */}
      {detailTask !== null && (
        <Modal
          transparent
          visible
          animationType="none"
          onRequestClose={closeSheet}
        >
          {/* scrim */}
          <TouchableWithoutFeedback onPress={closeSheet}>
            <Animated.View
              style={{
                flex: 1,
                backgroundColor: "rgba(0,0,0,0.38)",
                opacity: sheetAnim,
              }}
            />
          </TouchableWithoutFeedback>

          {/* sheet */}
          <Animated.View
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor: "#FFFFFF",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: 40,
              transform: [{ translateY: sheetTranslate }],
            }}
          >
            {/* drag handle */}
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: "#E5E7EB",
                alignSelf: "center",
                marginBottom: 20,
              }}
            />

            {/* colour strip + title */}
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: detailTask.categoryColor,
                  marginRight: 8,
                }}
              />
              <Text style={{ fontSize: 20, fontWeight: "800", color: "#1F2937", flex: 1 }}>
                {detailTask.title}
              </Text>
            </View>

            {/* time */}
            <Text style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 14 }}>
              🕐 {fmt12(detailTask.startTime)} – {fmt12(detailTask.endTime)}
            </Text>

            {/* meta row */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              <Chip
                label={detailTask.category}
                bg={detailTask.categoryColor + "22"}
                color={detailTask.categoryColor}
              />
              <Chip
                label={PRIORITY_META[detailTask.priority].label}
                bg={PRIORITY_META[detailTask.priority].bg}
                color={PRIORITY_META[detailTask.priority].color}
              />
              <Chip
                label={detailTask.status}
                bg={detailTask.status === "completed" ? "#DCFCE7" : "#EEF2FF"}
                color={detailTask.status === "completed" ? "#16A34A" : PRIMARY}
              />
            </View>

            {/* description */}
            {detailTask.description ? (
              <Text
                style={{
                  fontSize: 14,
                  color: "#6B7280",
                  lineHeight: 22,
                  marginBottom: 22,
                  padding: 14,
                  backgroundColor: "#F9FAFB",
                  borderRadius: 12,
                }}
              >
                {detailTask.description}
              </Text>
            ) : null}

            {/* reminders */}
            {detailTask.reminderBefore?.length > 0 && (
              <Text style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 20 }}>
                🔔 Reminder: {detailTask.reminderBefore.join(", ")} min before
              </Text>
            )}

            {/* action buttons */}
            <View style={{ flexDirection: "row", gap: 10 }}>
              {/* complete toggle */}
              <TouchableOpacity
                onPress={() => toggleComplete(detailTask)}
                style={{
                  flex: 1,
                  paddingVertical: 13,
                  borderRadius: 14,
                  alignItems: "center",
                  backgroundColor:
                    detailTask.status === "completed" ? "#F9FAFB" : "#DCFCE7",
                  borderWidth: 1.5,
                  borderColor:
                    detailTask.status === "completed" ? "#E5E7EB" : "#16A34A",
                }}
              >
                <Text
                  style={{
                    fontWeight: "700",
                    fontSize: 14,
                    color:
                      detailTask.status === "completed" ? "#6B7280" : "#16A34A",
                  }}
                >
                  {detailTask.status === "completed" ? "✓ Done" : "✅ Complete"}
                </Text>
              </TouchableOpacity>

              {/* edit */}
              <TouchableOpacity
                onPress={() => {
                  closeSheet();
                  setTimeout(
                    () => router.push(`/add-task?id=${detailTask.id}`),
                    260
                  );
                }}
                style={{
                  flex: 1,
                  paddingVertical: 13,
                  borderRadius: 14,
                  alignItems: "center",
                  backgroundColor: "#EEF2FF",
                  borderWidth: 1.5,
                  borderColor: "#A5B4FC",
                }}
              >
                <Text style={{ fontWeight: "700", fontSize: 14, color: PRIMARY }}>
                  ✏️ Edit
                </Text>
              </TouchableOpacity>

              {/* delete */}
              <TouchableOpacity
                onPress={() => deleteTask(detailTask)}
                style={{
                  flex: 1,
                  paddingVertical: 13,
                  borderRadius: 14,
                  alignItems: "center",
                  backgroundColor: "#FEE2E2",
                  borderWidth: 1.5,
                  borderColor: "#FCA5A5",
                }}
              >
                <Text style={{ fontWeight: "700", fontSize: 14, color: "#DC2626" }}>
                  🗑️ Delete
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

// ── small reusable components ─────────────────────────────────────────────────
function StatPill({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <View style={{ alignItems: "center", flex: 1 }}>
      <Text style={{ fontSize: 18, fontWeight: "800", color }}>{value}</Text>
      <Text style={{ fontSize: 11, color: "#9CA3AF", marginTop: 1 }}>{label}</Text>
    </View>
  );
}

function Chip({
  label,
  bg,
  color,
}: {
  label: string;
  bg: string;
  color: string;
}) {
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
        backgroundColor: bg,
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: "600", color }}>{label}</Text>
    </View>
  );
}

function AnimatedPressCard({
  onPress,
  children,
}: {
  onPress: () => void;
  children: React.ReactNode;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn = () => {
    Animated.spring(scale, {
      toValue: 0.98,
      useNativeDriver: Platform.OS !== "web",
      tension: 120,
      friction: 10,
    }).start();
  };

  const pressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: Platform.OS !== "web",
      tension: 120,
      friction: 10,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        activeOpacity={1}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}

