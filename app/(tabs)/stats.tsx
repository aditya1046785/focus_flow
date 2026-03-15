import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { Task } from "@/types";
import { updateTaskStatuses } from "@/utils/notifications";
import { deriveStatusForDate, taskOccursOnDate } from "@/utils/recurrence";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
    ActivityIndicator,
    SafeAreaView,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

type Period = "week" | "month" | "all";

type TaskOccurrence = {
  sourceTaskId: string;
  date: string;
  category: string;
  categoryColor: string;
  status: Task["status"];
};

const PRIMARY = "#6366F1";
const PERIOD_TABS: Array<{ key: Period; label: string }> = [
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All Time" },
];

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function todayMidnight(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateStr(dateStr: string): Date {
  const [y, mo, d] = dateStr.split("-").map(Number);
  return new Date(y, mo - 1, d, 0, 0, 0, 0);
}

function addDays(date: Date, amount: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
}

function eachDay(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  let cursor = new Date(start);
  while (cursor.getTime() <= end.getTime()) {
    days.push(new Date(cursor));
    cursor = addDays(cursor, 1);
  }
  return days;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

function buildOccurrences(tasks: Task[], start: Date, end: Date, nowMs: number): TaskOccurrence[] {
  const allDates = eachDay(start, end).map(toDateStr);
  const result: TaskOccurrence[] = [];

  for (const date of allDates) {
    for (const task of tasks) {
      if (!taskOccursOnDate(task, date)) continue;
      result.push({
        sourceTaskId: task.id,
        date,
        category: task.category,
        categoryColor: task.categoryColor,
        status: deriveStatusForDate(task, date, nowMs),
      });
    }
  }

  return result;
}

function completionMessage(rate: number, total: number): string {
  if (total === 0) return "Start small: one completed task today can ignite momentum.";
  if (rate >= 85) return "Excellent consistency. You are in a strong focus rhythm.";
  if (rate >= 65) return "Great progress. Keep stacking wins one task at a time.";
  if (rate >= 40) return "Solid base. Try reducing task load to improve completion quality.";
  return "Rough patch, not failure. Re-prioritize and restart with your top 1-2 tasks.";
}

function calculateStreak(tasks: Task[], today: Date, nowMs: number): number {
  let streak = 0;
  let cursor = new Date(today);

  while (true) {
    const dateStr = toDateStr(cursor);
    const dayOccurrences = tasks
      .filter((task) => taskOccursOnDate(task, dateStr))
      .map((task) => deriveStatusForDate(task, dateStr, nowMs));

    if (dayOccurrences.length === 0) break;
    const completed = dayOccurrences.filter((status) => status === "completed").length;
    if (completed === 0) break;

    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

export default function StatsScreen() {
  const { colors, isDark } = useThemeSettings();
  const [period, setPeriod] = useState<Period>("week");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      (async () => {
        setLoading(true);
        await updateTaskStatuses();
        const raw = await AsyncStorage.getItem("tasks");
        if (!active) return;
        setTasks(raw ? JSON.parse(raw) : []);
        setLoading(false);
      })();

      return () => {
        active = false;
      };
    }, [])
  );

  const analytics = useMemo(() => {
    const today = todayMidnight();
    const nowMs = Date.now();
    const earliest = tasks.length
      ? tasks
          .map((task) => parseDateStr(task.date).getTime())
          .sort((a, b) => a - b)[0]
      : today.getTime();

    const rangeStart =
      period === "week"
        ? startOfWeek(today)
        : period === "month"
        ? startOfMonth(today)
        : new Date(earliest);

    const occurrences = buildOccurrences(tasks, rangeStart, today, nowMs);
    const total = occurrences.length;
    const completed = occurrences.filter((occ) => occ.status === "completed").length;
    const missed = occurrences.filter((occ) => occ.status === "missed").length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    const categoryTotals = occurrences.reduce<
      Record<string, { count: number; color: string; completed: number }>
    >((acc, occ) => {
      if (!acc[occ.category]) {
        acc[occ.category] = { count: 0, color: occ.categoryColor || PRIMARY, completed: 0 };
      }
      acc[occ.category].count += 1;
      if (occ.status === "completed") acc[occ.category].completed += 1;
      return acc;
    }, {});

    const categoryRows = Object.entries(categoryTotals)
      .map(([category, value]) => ({
        category,
        color: value.color,
        count: value.count,
        completed: value.completed,
        pct: total > 0 ? Math.round((value.count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const chartBars: Array<{ label: string; value: number; sub?: string }> = [];

    if (period === "week") {
      const weekStart = startOfWeek(today);
      for (let i = 0; i < 7; i += 1) {
        const day = addDays(weekStart, i);
        const dayStr = toDateStr(day);
        const dayDone = occurrences.filter(
          (occ) => occ.date === dayStr && occ.status === "completed"
        ).length;
        chartBars.push({ label: WEEKDAY_SHORT[day.getDay()], value: dayDone });
      }
    } else if (period === "month") {
      const monthStart = startOfMonth(today);
      const days = eachDay(monthStart, today);
      const bucketMap = new Map<number, number>();
      for (const day of days) {
        const weekIndex = Math.floor((day.getDate() - 1) / 7);
        const done = occurrences.filter(
          (occ) => occ.date === toDateStr(day) && occ.status === "completed"
        ).length;
        bucketMap.set(weekIndex, (bucketMap.get(weekIndex) ?? 0) + done);
      }
      Array.from(bucketMap.entries())
        .sort((a, b) => a[0] - b[0])
        .forEach(([weekIndex, value]) => {
          chartBars.push({ label: `W${weekIndex + 1}`, value });
        });
    } else {
      const monthBuckets: Array<{ month: number; year: number; label: string; value: number }> = [];
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const label = MONTH_SHORT[d.getMonth()];
        monthBuckets.push({ month: d.getMonth(), year: d.getFullYear(), label, value: 0 });
      }

      for (const occ of occurrences) {
        if (occ.status !== "completed") continue;
        const d = parseDateStr(occ.date);
        const bucket = monthBuckets.find(
          (b) => b.month === d.getMonth() && b.year === d.getFullYear()
        );
        if (bucket) bucket.value += 1;
      }

      monthBuckets.forEach((b) => chartBars.push({ label: b.label, value: b.value }));
    }

    const maxBar = Math.max(1, ...chartBars.map((b) => b.value));
    const barData = chartBars.map((bar) => ({
      ...bar,
      heightPct: Math.max(8, Math.round((bar.value / maxBar) * 100)),
    }));

    const streak = calculateStreak(tasks, today, nowMs);

    return {
      total,
      completed,
      missed,
      completionRate,
      categoryRows,
      barData,
      streak,
      message: completionMessage(completionRate, total),
    };
  }, [period, tasks]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={colors.background}
      />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.5 }}>
          Stats
        </Text>

        {loading ? (
          <View style={{ flex: 1, minHeight: 240, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          {PERIOD_TABS.map((tab) => {
            const selected = period === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setPeriod(tab.key)}
                style={{
                  flex: 1,
                  borderRadius: 20,
                  paddingVertical: 10,
                  alignItems: "center",
                  backgroundColor: selected ? PRIMARY : "#F3F4F6",
                  borderWidth: selected ? 0 : 1,
                  borderColor: "#E5E7EB",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: selected ? "#FFFFFF" : "#6B7280",
                  }}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 18, gap: 10 }}>
          <StatCard label="Total" value={String(analytics.total)} color="#6B7280" />
          <StatCard label="Completed" value={String(analytics.completed)} color="#16A34A" />
          <StatCard label="Missed" value={String(analytics.missed)} color="#DC2626" />
          <StatCard
            label="Completion Rate"
            value={`${analytics.completionRate}%`}
            color={PRIMARY}
          />
        </View>

        <SectionCard title="Completion Trend">
          <View style={{ height: 168, flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
            {analytics.barData.map((bar, index) => (
              <View key={`${bar.label}-${index}`} style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ fontSize: 10, color: "#9CA3AF", marginBottom: 6 }}>{bar.value}</Text>
                <View
                  style={{
                    width: "100%",
                    height: 120,
                    borderRadius: 10,
                    backgroundColor: "#EEF2FF",
                    justifyContent: "flex-end",
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      height: `${bar.heightPct}%`,
                      backgroundColor: PRIMARY,
                      borderRadius: 10,
                    }}
                  />
                </View>
                <Text style={{ fontSize: 11, color: "#6B7280", marginTop: 6, fontWeight: "600" }}>
                  {bar.label}
                </Text>
              </View>
            ))}
          </View>
        </SectionCard>

        <SectionCard title="Category Breakdown">
          {analytics.categoryRows.length === 0 ? (
            <Text style={{ fontSize: 13, color: "#9CA3AF" }}>No task data yet.</Text>
          ) : (
            analytics.categoryRows.map((row) => (
              <View key={row.category} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                  <Text style={{ fontSize: 13, color: "#374151", fontWeight: "700" }}>
                    {row.category}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#9CA3AF" }}>
                    {row.count} tasks ({row.pct}%)
                  </Text>
                </View>
                <View style={{ height: 10, borderRadius: 999, backgroundColor: "#F3F4F6", overflow: "hidden" }}>
                  <View
                    style={{
                      width: `${Math.max(4, row.pct)}%`,
                      height: "100%",
                      backgroundColor: row.color || PRIMARY,
                    }}
                  />
                </View>
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard title="Consistency">
          <View
            style={{
              borderRadius: 14,
              backgroundColor: "#FFF7ED",
              borderWidth: 1,
              borderColor: "#FED7AA",
              paddingVertical: 14,
              paddingHorizontal: 14,
            }}
          >
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#9A3412" }}>
              🔥 {analytics.streak} day streak
            </Text>
            <Text style={{ marginTop: 4, fontSize: 13, color: "#B45309" }}>
              Days with at least one completed task in a row.
            </Text>
          </View>
        </SectionCard>

        <SectionCard title="Motivation">
          <Text style={{ fontSize: 14, lineHeight: 22, color: "#374151" }}>
            {analytics.message}
          </Text>
        </SectionCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useThemeSettings();

  return (
    <View
      style={{
        marginTop: 16,
        padding: 14,
        borderRadius: 16,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: 12 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  const { colors } = useThemeSettings();

  return (
    <View
      style={{
        width: "48.5%",
        borderRadius: 14,
        backgroundColor: colors.mutedCard,
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 14,
        paddingHorizontal: 12,
      }}
    >
      <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: "700", marginBottom: 6 }}>
        {label}
      </Text>
      <Text style={{ fontSize: 24, fontWeight: "800", color }}>{value}</Text>
    </View>
  );
}
