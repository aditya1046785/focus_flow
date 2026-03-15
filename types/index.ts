export interface Task {
  id: string;
  title: string;
  description: string;
  date: string;           // "YYYY-MM-DD"
  startTime: string;      // "HH:mm"
  endTime: string;        // "HH:mm"
  category: string;
  categoryColor: string;
  priority: "low" | "medium" | "high";
  reminderBefore: number[];
  autoDND: boolean;
  focusMode: boolean;
  status: "upcoming" | "in-progress" | "completed" | "missed";
  repeat: "none" | "daily" | "weekdays" | "weekly" | "monthly";
  completedDates: string[];
  createdAt: string;
  notificationIds?: string[];
}

export interface DayStats {
  date: string;
  tasksCompleted: number;
  tasksTotal: number;
}
