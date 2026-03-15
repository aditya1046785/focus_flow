import { Task } from "@/types";

export type VisibleTask = Task & {
  sourceTaskId: string;
  occurrenceDate: string;
  displayKey: string;
};

function parseDate(dateStr: string): Date {
  const [y, mo, d] = dateStr.split("-").map(Number);
  return new Date(y, mo - 1, d, 0, 0, 0, 0);
}

function taskDateTimeMs(dateStr: string, timeStr: string): number {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const [h, m] = timeStr.split(":").map(Number);
  return new Date(y, mo - 1, d, h, m, 0, 0).getTime();
}

export function taskOccursOnDate(task: Task, dateStr: string): boolean {
  if (task.repeat === "none") {
    return task.date === dateStr;
  }

  const startDate = parseDate(task.date);
  const targetDate = parseDate(dateStr);
  if (targetDate.getTime() < startDate.getTime()) return false;

  if (task.repeat === "daily") return true;

  if (task.repeat === "weekdays") {
    const day = targetDate.getDay();
    return day >= 1 && day <= 5;
  }

  if (task.repeat === "weekly") {
    const dayDiff = Math.floor(
      (targetDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)
    );
    return dayDiff % 7 === 0;
  }

  if (task.repeat === "monthly") {
    return targetDate.getDate() === startDate.getDate();
  }

  return false;
}

export function deriveStatusForDate(
  task: Task,
  dateStr: string,
  nowMs: number
): Task["status"] {
  if (task.repeat !== "none" && task.completedDates.includes(dateStr)) {
    return "completed";
  }

  if (task.repeat === "none") {
    return task.status;
  }

  const startMs = taskDateTimeMs(dateStr, task.startTime);
  const endMs = taskDateTimeMs(dateStr, task.endTime);

  if (nowMs >= startMs && nowMs < endMs) return "in-progress";
  if (nowMs >= endMs) return "missed";
  return "upcoming";
}

export function getTasksForDate(
  tasks: Task[],
  dateStr: string,
  nowMs: number = Date.now()
): VisibleTask[] {
  return tasks
    .filter((task) => taskOccursOnDate(task, dateStr))
    .map((task) => ({
      ...task,
      date: dateStr,
      status: deriveStatusForDate(task, dateStr, nowMs),
      sourceTaskId: task.id,
      occurrenceDate: dateStr,
      displayKey: `${task.id}__${dateStr}`,
    }))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function toggleTaskCompletionForDate(
  tasks: Task[],
  visibleTask: VisibleTask
): Task[] {
  if (visibleTask.repeat === "none") {
    return tasks.map((task) =>
      task.id === visibleTask.sourceTaskId
        ? {
            ...task,
            status:
              task.status === "completed"
                ? ("upcoming" as const)
                : ("completed" as const),
          }
        : task
    );
  }

  return tasks.map((task) => {
    if (task.id !== visibleTask.sourceTaskId) return task;

    const done = task.completedDates.includes(visibleTask.occurrenceDate);
    const nextCompletedDates = done
      ? task.completedDates.filter((d) => d !== visibleTask.occurrenceDate)
      : [...task.completedDates, visibleTask.occurrenceDate];

    return {
      ...task,
      completedDates: nextCompletedDates,
    };
  });
}
