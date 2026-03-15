<p align="center">
  <img src="https://img.shields.io/badge/focus__flow-v1.0.0-6366F1?style=for-the-badge&labelColor=0f0f0f" />
  <img src="https://img.shields.io/badge/built_with-expo_+_react_native-0f0f0f?style=for-the-badge&logo=expo&logoColor=white" />
  <img src="https://img.shields.io/badge/ai_crafted-10_steps-6366F1?style=for-the-badge&labelColor=0f0f0f" />
</p>

```
███████╗ ██████╗  ██████╗██╗   ██╗███████╗    ███████╗██╗      ██████╗ ██╗    ██╗
██╔════╝██╔═══██╗██╔════╝██║   ██║██╔════╝    ██╔════╝██║     ██╔═══██╗██║    ██║
█████╗  ██║   ██║██║     ██║   ██║███████╗    █████╗  ██║     ██║   ██║██║ █╗ ██║
██╔══╝  ██║   ██║██║     ██║   ██║╚════██║    ██╔══╝  ██║     ██║   ██║██║███╗██║
██║     ╚██████╔╝╚██████╗╚██████╔╝███████║    ██║     ███████╗╚██████╔╝╚███╔███╔╝
╚═╝      ╚═════╝  ╚═════╝ ╚═════╝ ╚══════╝    ╚═╝     ╚══════╝ ╚═════╝  ╚══╝╚══╝
```

<p align="center">
  <strong>Your tasks. Your time. Your flow.</strong><br/>
  <sub>A personal productivity app — not built from a template. Built from scratch. With intention.</sub>
</p>

---

## The Problem with Most To-Do Apps

> They remember your tasks. They forget you're human.

Most productivity apps give you a list and a checkbox. FocusFlow gives you a *system* — one that understands how your day actually moves: the gaps, the transitions, the moments where focus breaks and needs to be rebuilt.

This isn't a clone. This was engineered step by step, screen by screen, logic by logic — with AI agents executing a precise 10-step build plan — to feel like it was made *for one person*. Because it was.

---

## What's Inside

```
focus_flow/
├── 🏠  Home Screen         → Your day at a glance. Date selector. Task cards. Live status.
├── ➕  Add / Edit Task      → Rich task creation with time, priority, category, reminders
├── 📅  Calendar View        → Month grid with dot indicators. Visual time ownership.
├── 📊  Stats Screen         → Streaks. Completion rates. Honest performance mirrors.
├── ⚙️  Settings             → Dark mode. Export. Profile. Your rules.
└── 🧠  The Engine           → Notifications. DND logic. Focus timer. Auto status.
```

---

## Feature Breakdown

### 🗓️ Intelligent Task Scheduling
- Tasks carry **start time, end time, date, category, and priority**
- The app knows what's **upcoming → in-progress → completed → missed**
- Auto status updates run in the background — no manual tracking

### 🔔 Real Push Notifications (Not Fake Ones)
- Scheduled via `expo-notifications` — fires even when app is closed
- Reminder chains: *"Starts in 10 min"* → *"Started"* → *"Time's up"*
- **Back-to-back task logic**: if your next task starts within 15 minutes, the "task ended" ping is skipped — replaced with *"Next: [Task] in X min"*
- Edit or delete a task? Old notifications are **automatically cancelled**

### 🔕 DND Mode (Visual + Smart)
- When an in-progress task has Auto DND enabled → a live banner appears
- Short gaps between tasks? **DND stays active** — no false sense of break
- Visual indicator + manual reminder = no accidental phone distractions

### ⏱️ Focus Timer (Floating)
- An animated floating card rides above the tab bar during active focus tasks
- Live countdown — *"42:15 remaining"*
- One tap to complete early. One tap to minimize. Zero friction.

### 🔁 Recurring Tasks
- Daily, Weekdays, Weekly, Monthly
- Every day's completion is **independent** — missing Monday doesn't mark Tuesday missed
- Visual `🔁` indicator on recurring cards

### 📊 Stats That Actually Mean Something
- Weekly / Monthly / All-Time views
- Completion rate, streaks 🔥, category breakdowns
- Motivational messages that shift based on **real performance data** — not hardcoded fluff

### 🌑 Full Dark Mode
- Implemented via **React Context** — propagates across every screen
- Not an afterthought. Built into the theme layer from the ground up.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Expo (React Native) |
| Navigation | Expo Router (file-based) |
| Styling | NativeWind (Tailwind for RN) |
| Storage | AsyncStorage |
| Notifications | expo-notifications |
| Haptics | expo-haptics |
| Date/Time Picker | @react-native-community/datetimepicker |
| State | React Context + useState/useCallback |
| IDs | UUID |

---

## How It Was Built — The 10-Step Architecture

This app wasn't scaffolded from a boilerplate. It was assembled across **10 deliberate build phases**, each one adding a layer without breaking what existed before:

```
Step 01 — Foundation         Home screen, date selector, empty state, FAB
Step 02 — Task Creation      Full add-task form: time, category, priority, reminders
Step 03 — Data + CRUD        AsyncStorage integration, task cards, detail sheet, edit/delete
Step 04 — Notifications      Real scheduled push notifications, cancel logic, back-to-back flow
Step 05 — DND + Focus Timer  DND banner, floating countdown timer, smart gap logic
Step 06 — Calendar           Month grid, dot indicators, date-based task filtering
Step 07 — Recurring Tasks    Repeat rules, independent daily completion, completedDates[]
Step 08 — Stats              Charts (built with Views), streaks, category breakdowns
Step 09 — Settings           Dark mode via Context, profile, export, data management
Step 10 — Polish             Animations, haptics, keyboard handling, pull-to-refresh, zero errors
```

Each step was a contract: *add without breaking*. The result is a codebase that grew deliberately — not patched together.

---

## Getting Started

```bash
# Clone the repo
git clone https://github.com/aditya1046785/focus_flow.git
cd focus_flow

# Install dependencies
npm install

# Start the app
npx expo start
```

> Scan the QR code with **Expo Go** (iOS/Android) or run on a simulator.

### Prerequisites
- Node.js 18+
- Expo CLI
- Expo Go app on your phone (for physical device testing)

---

## Data Model

Every task is a single, self-contained object:

```typescript
{
  id: string,                          // UUID
  title: string,
  description: string,
  date: "YYYY-MM-DD",
  startTime: "HH:mm",
  endTime: "HH:mm",
  category: string,
  categoryColor: string,
  priority: "low" | "medium" | "high",
  reminderBefore: number[],            // e.g., [5, 10, 30]
  autoDND: boolean,
  focusMode: boolean,
  status: "upcoming" | "in-progress" | "completed" | "missed",
  repeat: "none" | "daily" | "weekdays" | "weekly" | "monthly",
  completedDates: string[],            // for recurring task tracking
  notificationIds: string[],           // for cancellation on edit/delete
  createdAt: string
}
```

---

## Philosophy

> Most apps want your attention. This one protects it.

FocusFlow was built for one user — but designed with one idea: that **a tool should disappear when it's working**. You shouldn't think about the app. You should think about the work.

The DND banner, the floating timer, the smart notification chains — none of it is clever for cleverness's sake. Every feature exists to reduce the gap between *"I need to focus"* and *"I am focused."*

---

## Roadmap (Personal Wishlist)

- [ ] Widget support (home screen task glance)
- [ ] Siri Shortcuts integration
- [ ] Cloud sync (personal server / Supabase)
- [ ] Weekly review screen
- [ ] Focus session history + analytics

---

## License

Built for personal use. Feel free to fork, learn from it, break it, rebuild it better.

---

<p align="center">
  <sub>Crafted with obsession. Powered by Expo. Engineered in 10 steps.</sub><br/>
  <sub>Made by a human who wanted a productivity app that felt like theirs.</sub>
</p>