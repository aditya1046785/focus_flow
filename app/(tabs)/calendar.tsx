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
    View,
} from "react-native";

const PRIMARY = "#6366F1";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAY_FULL = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];

const PRIORITY_META: Record<
  Task["priority"],
  { label: string; color: string; bg: string }
> = {
  low: { label: "Low", color: "#16A34A", bg: "#DCFCE7" },
  medium: { label: "Medium", color: "#CA8A04", bg: "#FEF9C3" },
  high: { label: "High", color: "#DC2626", bg: "#FEE2E2" },
};

type CalendarCell = {
  date: Date;
  key: string;
  inCurrentMonth: boolean;
};

function todayMidnight(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function isSameDate(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

function toDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fmt12(hhmm: string): string {
  const [hh, mm] = hhmm.split(":").map(Number);
  const ampm = hh >= 12 ? "PM" : "AM";
  const hour = hh % 12 || 12;
  return `${hour}:${mm.toString().padStart(2, "0")} ${ampm}`;
}

function formatSelectedDate(date: Date): string {
  return `${DAY_FULL[date.getDay()]}, ${date.getDate()} ${MONTH_FULL[date.getMonth()]} ${date.getFullYear()}`;
}

function formatMonthYear(date: Date): string {
  return `${MONTH_FULL[date.getMonth()]} ${date.getFullYear()}`;
}

function buildMonthCells(monthDate: Date): CalendarCell[] {
  const firstOfMonth = startOfMonth(monthDate);
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(firstOfMonth.getDate() - firstOfMonth.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return {
      date,
      key: date.toISOString(),
      inCurrentMonth: date.getMonth() === monthDate.getMonth(),
    };
  });
}

export default function CalendarScreen() {
  const router = useRouter();
  const { colors, isDark } = useThemeSettings();
  const today = todayMidnight();

  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detailTask, setDetailTask] = useState<VisibleTask | null>(null);
  const sheetAnim = useRef(new Animated.Value(0)).current;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const loadTasks = useCallback(async () => {
    await updateTaskStatuses();
    const raw = await AsyncStorage.getItem("tasks");
    setAllTasks(raw ? JSON.parse(raw) : []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      (async () => {
        setLoading(true);
        try {
          await loadTasks();
        } finally {
          if (isActive) setLoading(false);
        }
      })();

      return () => {
        isActive = false;
      };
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

  const selectedDateStr = toDateStr(selectedDate);
  const selectedTasks = getTasksForDate(allTasks, selectedDateStr, now);

  const monthCells = buildMonthCells(visibleMonth);

  const tasksByDate = monthCells.reduce<Record<string, VisibleTask[]>>((accumulator, cell) => {
    const dateKey = toDateStr(cell.date);
    accumulator[dateKey] = getTasksForDate(allTasks, dateKey, now);
    return accumulator;
  }, {});

  const persistTasks = async (updated: Task[]) => {
    setAllTasks(updated);
    await AsyncStorage.setItem("tasks", JSON.stringify(updated));
  };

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
            const updated = allTasks.filter((currentTask) => currentTask.id !== task.sourceTaskId);
            await persistTasks(updated);
          },
        },
      ]
    );
  };

  const shiftMonth = (offset: number) => {
    const nextMonth = new Date(visibleMonth);
    nextMonth.setMonth(nextMonth.getMonth() + offset);
    nextMonth.setDate(1);
    setVisibleMonth(nextMonth);

    if (
      selectedDate.getMonth() !== nextMonth.getMonth() ||
      selectedDate.getFullYear() !== nextMonth.getFullYear()
    ) {
      setSelectedDate(new Date(nextMonth));
    }
  };

  const onSelectDate = (date: Date) => {
    setSelectedDate(date);

    if (
      date.getMonth() !== visibleMonth.getMonth() ||
      date.getFullYear() !== visibleMonth.getFullYear()
    ) {
      setVisibleMonth(startOfMonth(date));
    }
  };

  const sheetTranslate = sheetAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [600, 0],
  });

  const renderTask = ({ item }: { item: VisibleTask }) => {
    const done = item.status === "completed";
    const priorityMeta = PRIORITY_META[item.priority];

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
        <View
          style={{
            width: 4,
            backgroundColor: item.categoryColor || PRIMARY,
          }}
        />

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
            {fmt12(item.startTime)} - {fmt12(item.endTime)}
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 20,
                backgroundColor: item.categoryColor
                  ? `${item.categoryColor}22`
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

            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 20,
                backgroundColor: priorityMeta.bg,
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
                  backgroundColor: priorityMeta.color,
                }}
              />
              <Text style={{ fontSize: 11, fontWeight: "600", color: priorityMeta.color }}>
                {priorityMeta.label}
              </Text>
            </View>
          </View>
        </View>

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

  const renderCalendarHeader = () => (
    <View>
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 18,
          paddingBottom: 8,
        }}
      >
        <Text
          style={{
            fontSize: 26,
            fontWeight: "800",
            color: colors.text,
            letterSpacing: -0.4,
            marginBottom: 16,
          }}
        >
          Calendar
        </Text>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 18,
          }}
        >
          <TouchableOpacity
            onPress={() => shiftMonth(-1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: "#F9FAFB",
              borderWidth: 1,
              borderColor: "#E5E7EB",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 18, color: "#374151", fontWeight: "700" }}>‹</Text>
          </TouchableOpacity>

          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text }}>
            {formatMonthYear(visibleMonth)}
          </Text>

          <TouchableOpacity
            onPress={() => shiftMonth(1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: "#F9FAFB",
              borderWidth: 1,
              borderColor: "#E5E7EB",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 18, color: "#374151", fontWeight: "700" }}>›</Text>
          </TouchableOpacity>
        </View>

        <View
          style={{
            borderRadius: 22,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 10,
            paddingVertical: 14,
            shadowColor: "#0F172A",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.05,
            shadowRadius: 12,
            elevation: 3,
          }}
        >
          <View style={{ flexDirection: "row", marginBottom: 10 }}>
            {WEEKDAY_LABELS.map((label) => (
              <View key={label} style={{ width: "14.2857%", alignItems: "center" }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: "#9CA3AF",
                    letterSpacing: 0.3,
                  }}
                >
                  {label}
                </Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {monthCells.map((cell) => {
              const isTodayCell = isSameDate(cell.date, today);
              const isSelectedCell = isSameDate(cell.date, selectedDate);
              const dateKey = toDateStr(cell.date);
              const cellTasks = tasksByDate[dateKey] ?? [];
              const visibleDots = cellTasks.slice(0, 3);

              return (
                <View
                  key={cell.key}
                  style={{
                    width: "14.2857%",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => onSelectDate(cell.date)}
                    activeOpacity={0.8}
                    style={{ alignItems: "center" }}
                  >
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: isTodayCell ? PRIMARY : "transparent",
                        borderWidth: isSelectedCell ? 2 : 0,
                        borderColor: isSelectedCell ? PRIMARY : "transparent",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: isSelectedCell || isTodayCell ? "800" : "600",
                          color: isTodayCell
                            ? "#FFFFFF"
                            : cell.inCurrentMonth
                            ? "#1F2937"
                            : "#CBD5E1",
                        }}
                      >
                        {cell.date.getDate()}
                      </Text>
                    </View>

                    <View
                      style={{
                        minHeight: 10,
                        marginTop: 4,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 4,
                      }}
                    >
                      {visibleDots.map((task) => (
                        <View
                          key={task.id}
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: task.categoryColor || PRIMARY,
                          }}
                        />
                      ))}
                    </View>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>

        <View style={{ marginTop: 22, marginBottom: 10, paddingHorizontal: 2 }}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text }}>
            {formatSelectedDate(selectedDate)}
          </Text>
          <Text style={{ marginTop: 4, fontSize: 13, color: colors.textSecondary, fontWeight: "500" }}>
            {selectedTasks.length} task{selectedTasks.length === 1 ? "" : "s"}
          </Text>
        </View>
      </View>
    </View>
  );

  const emptyState = (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        marginHorizontal: 20,
        marginTop: 12,
        paddingHorizontal: 28,
        paddingVertical: 42,
        borderRadius: 20,
        backgroundColor: "#F9FAFB",
        borderWidth: 1,
        borderColor: "#F3F4F6",
      }}
    >
      <Text style={{ fontSize: 34, marginBottom: 14 }}>📅</Text>
      <Text style={{ fontSize: 18, fontWeight: "700", color: "#1F2937", textAlign: "center" }}>
        No tasks on this date
      </Text>
      <Text
        style={{
          marginTop: 8,
          fontSize: 14,
          lineHeight: 22,
          color: "#9CA3AF",
          textAlign: "center",
        }}
      >
        Pick another day or add a new task to start planning this date.
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={colors.background}
      />

      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList<VisibleTask>
          data={selectedTasks}
          keyExtractor={(task) => task.displayKey}
          renderItem={renderTask}
          ListHeaderComponent={renderCalendarHeader}
          ListEmptyComponent={emptyState}
          contentContainerStyle={{ paddingBottom: 30, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
        />
      )}

      {detailTask !== null && (
        <Modal transparent visible animationType="none" onRequestClose={closeSheet}>
          <TouchableWithoutFeedback onPress={closeSheet}>
            <Animated.View
              style={{
                flex: 1,
                backgroundColor: "rgba(0,0,0,0.38)",
                opacity: sheetAnim,
              }}
            />
          </TouchableWithoutFeedback>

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

            <Text style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 14 }}>
              🕐 {fmt12(detailTask.startTime)} - {fmt12(detailTask.endTime)}
            </Text>

            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              <Chip
                label={detailTask.category}
                bg={`${detailTask.categoryColor}22`}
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

            {detailTask.reminderBefore?.length > 0 && (
              <Text style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 20 }}>
                🔔 Reminder: {detailTask.reminderBefore.join(", ")} min before
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                onPress={() => toggleComplete(detailTask)}
                style={{
                  flex: 1,
                  paddingVertical: 13,
                  borderRadius: 14,
                  alignItems: "center",
                  backgroundColor: detailTask.status === "completed" ? "#F9FAFB" : "#DCFCE7",
                  borderWidth: 1.5,
                  borderColor: detailTask.status === "completed" ? "#E5E7EB" : "#16A34A",
                }}
              >
                <Text
                  style={{
                    fontWeight: "700",
                    fontSize: 14,
                    color: detailTask.status === "completed" ? "#6B7280" : "#16A34A",
                  }}
                >
                  {detailTask.status === "completed" ? "✓ Done" : "✅ Complete"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  closeSheet();
                  setTimeout(() => router.push(`/add-task?id=${detailTask.id}`), 260);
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
