import { Task } from "@/types";
import { getSettings } from "@/utils/settings";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// ── module-level handler (must be called before any notification fires) ───────
export function configureNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

// ── Android notification channel ─────────────────────────────────────────────
export async function setupAndroidChannel() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("focusflow", {
      name: "FocusFlow",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 250, 250],
    });
  }
}

// ── permission request ────────────────────────────────────────────────────────
export async function requestNotificationPermissions(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

// ── helpers ───────────────────────────────────────────────────────────────────
function taskDateTimeMs(dateStr: string, timeStr: string): number {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const [h, m] = timeStr.split(":").map(Number);
  return new Date(y, mo - 1, d, h, m, 0, 0).getTime();
}

/** Schedule a single notification at an absolute timestamp.
 *  Returns null (and skips scheduling) if the trigger is not at least
 *  5 seconds in the future. */
async function scheduleAt(
  title: string,
  body: string,
  taskId: string,
  triggerMs: number
): Promise<string | null> {
  if (triggerMs <= Date.now() + 5_000) return null;
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: { taskId },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(triggerMs),
    },
  });
  return id;
}

// ── cancel all stored notification IDs for a task ────────────────────────────
export async function cancelTaskNotifications(task: Task): Promise<void> {
  const ids = (task as Task & { notificationIds?: string[] }).notificationIds;
  if (!ids?.length) return;
  await Promise.all(
    ids.map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    )
  );
}

// ── schedule all notifications for a task; returns the new ID list ────────────
export async function scheduleTaskNotifications(
  task: Task,
  allTasks: Task[]
): Promise<string[]> {
  const settings = await getSettings();
  const ids: string[] = [];
  const startMs = taskDateTimeMs(task.date, task.startTime);
  const endMs = taskDateTimeMs(task.date, task.endTime);

  // 1. Reminder notifications — X minutes before start
  for (const min of task.reminderBefore) {
    const id = await scheduleAt(
      "📋 FocusFlow",
      `${task.title} starts in ${min} minute${min === 1 ? "" : "s"}`,
      task.id,
      startMs - min * 60_000
    );
    if (id) ids.push(id);
  }

  // 2. Task-start notification
  const startId = await scheduleAt(
    "🎯 FocusFlow",
    `${task.title} has started! Focus time.`,
    task.id,
    startMs
  );
  if (startId) ids.push(startId);

  // 3. Task-end notification — detect back-to-back tasks
  const nextTask = allTasks
    .filter((t) => t.id !== task.id && t.date === task.date)
    .map((t) => ({
      t,
      nextStartMs: taskDateTimeMs(t.date, t.startTime),
    }))
    .filter(({ nextStartMs }) => {
      const gap = nextStartMs - endMs;
      return gap >= 0 && gap <= settings.dndGapThreshold * 60_000;
    })
    .sort((a, b) => a.nextStartMs - b.nextStartMs)[0];

  if (nextTask) {
    const gapMin = Math.round((nextTask.nextStartMs - endMs) / 60_000);
    const endBody =
      gapMin === 0
        ? `⏭️ Next: ${nextTask.t.title} starts now!`
        : `⏭️ Next: ${nextTask.t.title} starts in ${gapMin} min`;
    const id = await scheduleAt("📋 FocusFlow", endBody, task.id, endMs);
    if (id) ids.push(id);
  } else {
    const id = await scheduleAt(
      "✅ FocusFlow",
      `Time's up for ${task.title}!`,
      task.id,
      endMs
    );
    if (id) ids.push(id);
  }

  return ids;
}

// ── auto-update task statuses based on wall-clock time ───────────────────────
export async function updateTaskStatuses(): Promise<void> {
  const raw = await AsyncStorage.getItem("tasks");
  if (!raw) return;

  const tasks: (Task & { notificationIds?: string[] })[] = JSON.parse(raw);
  const now = Date.now();
  let changed = false;

  const updated = tasks.map((task) => {
    // Recurring tasks are evaluated per occurrence date at render time.
    if (task.repeat !== "none") return task;

    // Never override a task the user explicitly completed
    if (task.status === "completed") return task;

    const startMs = taskDateTimeMs(task.date, task.startTime);
    const endMs = taskDateTimeMs(task.date, task.endTime);

    let next: Task["status"];
    if (now >= startMs && now < endMs) {
      next = "in-progress";
    } else if (now >= endMs) {
      next = "missed";
    } else {
      next = "upcoming";
    }

    if (next !== task.status) {
      changed = true;
      return { ...task, status: next };
    }
    return task;
  });

  if (changed) {
    await AsyncStorage.setItem("tasks", JSON.stringify(updated));
  }
}
