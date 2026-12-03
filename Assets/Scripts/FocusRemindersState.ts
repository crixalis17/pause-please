// Tracks simulated phone activity and reminder state against an injected clock.
// No Lens components or UI framework dependencies.
export type TaskPriority = "Low" | "Normal" | "High";
export type TaskAction = "Acknowledge" | "Snooze" | "Done";

export interface DailySchedule {
    hour: number;
    minute: number;
    required: boolean;
}

export interface TaskDraft {
    title: string;
    deadline: number;
    priority: TaskPriority;
    estimateSeconds: number;
    daily?: DailySchedule;
}

export interface FocusTask extends TaskDraft {
    id: number;
    status: "pending" | "active" | "done";
    timerEndsAt?: number;
    snoozedUntil?: number;
}

interface ScrollSession {
    elapsed: number;
    lastInputAt: number;
    continuous: boolean;
}

export const SAMPLE_APP = "Sample feed";
export const MAX_TASK_TITLE_LENGTH = 48;
// A brief mouse lift between swipes is part of the same scrolling burst.
const SCROLL_IDLE_SECONDS = 1.25;

const priorityRank: Record<TaskPriority, number> = { Low: 0, Normal: 1, High: 2 };

export class FocusRemindersState {
    private readonly scrollSessions = new Map<string, ScrollSession>();
    private readonly tasks: FocusTask[] = [];
    private nextTaskId = 1;
    private scrollBreakVisible = false;
    private sittingBreakVisible = false;
    private seatedSince: number | null = null;
    private promptedThisSittingSession = false;

    constructor(
        private scrollThreshold = 10,
        private carryGap = 30,
        private snoozeSeconds = 5,
        private sittingThreshold = 15,
    ) {}

    readScrollTime(now: number): number {
        const session = this.scrollSessions.get(SAMPLE_APP);
        return session && now - session.lastInputAt <= this.carryGap ? session.elapsed : 0;
    }

    recordScroll(app: string, now: number): boolean {
        if (this.isBreakVisible()) return false;
        let session = this.scrollSessions.get(app);
        if (!session || now - session.lastInputAt > this.carryGap) {
            session = { elapsed: 0, lastInputAt: now, continuous: false };
            this.scrollSessions.set(app, session);
        }
        const interval = now - session.lastInputAt;
        if (session.continuous && interval > 0 && interval <= SCROLL_IDLE_SECONDS) {
            session.elapsed += interval;
        }
        session.lastInputAt = now;
        session.continuous = true;
        if (session.elapsed >= this.scrollThreshold) {
            this.scrollSessions.delete(app);
            this.scrollBreakVisible = true;
        }
        return true;
    }

    endScroll(app: string): void {
        const session = this.scrollSessions.get(app);
        if (session) session.continuous = false;
    }

    putPhoneAway(): void {
        this.endScroll(SAMPLE_APP);
        this.scrollBreakVisible = false;
    }

    dismissBreak(): void {
        this.scrollBreakVisible = false;
        this.sittingBreakVisible = false;
    }

    isBreakVisible(): boolean {
        return this.scrollBreakVisible || this.sittingBreakVisible;
    }

    isScrollBreakVisible(): boolean {
        return this.scrollBreakVisible;
    }

    updateSitting(seated: boolean, now: number): void {
        if (!seated) {
            this.seatedSince = null;
            this.promptedThisSittingSession = false;
            this.sittingBreakVisible = false;
            return;
        }
        this.seatedSince ??= now;
        if (!this.promptedThisSittingSession && now - this.seatedSince >= this.sittingThreshold) {
            this.sittingBreakVisible = true;
            this.promptedThisSittingSession = true;
        }
    }

    addTask(draft: TaskDraft): FocusTask {
        const task: FocusTask = { ...draft, id: this.nextTaskId++, status: "pending" };
        this.tasks.push(task);
        return task;
    }

    readActiveTask(): FocusTask | null {
        return this.tasks.find((task) => task.status === "active") ?? null;
    }

    readPendingTasks(now: number): { due: FocusTask[]; upcoming: FocusTask[] } {
        const due: FocusTask[] = [];
        const upcoming: FocusTask[] = [];
        for (const task of this.tasks.filter((task) => task.status === "pending").sort(compareTasks)) {
            const list = this.reminderWindowOpen(task, now) ? due : upcoming;
            list.push(task);
        }
        return { due, upcoming };
    }

    readDueTasks(now: number): FocusTask[] {
        return this.tasks.filter((task) => this.isDue(task, now)).sort(compareTasks);
    }

    private isDue(task: FocusTask, now: number): boolean {
        if ((task.snoozedUntil ?? -Infinity) > now) return false;
        if (task.status === "active") return (task.timerEndsAt ?? Infinity) <= now;
        if (task.status !== "pending") return false;
        return this.reminderWindowOpen(task, now);
    }

    private reminderWindowOpen(task: FocusTask, now: number): boolean {
        return now >= task.deadline - (task.daily ? 0 : task.estimateSeconds);
    }

    readActions(task: FocusTask, now: number): TaskAction[] {
        if (!this.isDue(task, now)) return [];

        const actions: TaskAction[] = [];
        const otherActive = this.readActiveTask();
        if (!otherActive || otherActive.id === task.id) actions.push("Acknowledge");
        actions.push("Snooze", "Done");
        return actions;
    }

    actOnTask(id: number, action: TaskAction, now: number): void {
        const task = this.tasks.find((candidate) => candidate.id === id);
        if (!task) return;
        if (action === "Done") {
            if (task.status !== "done" && (!task.daily || this.reminderWindowOpen(task, now))) {
                this.completeTask(task, now);
            }
            return;
        }
        if (!this.readActions(task, now).includes(action)) return;

        switch (action) {
            case "Acknowledge":
                task.status = "active";
                task.timerEndsAt = now + task.estimateSeconds;
                task.snoozedUntil = undefined;
                break;
            case "Snooze":
                task.snoozedUntil = now + this.snoozeSeconds;
                break;
        }
    }

    private completeTask(task: FocusTask, now: number): void {
        task.timerEndsAt = undefined;
        task.snoozedUntil = undefined;
        if (task.daily) {
            task.deadline = dailyOccurrence(task.daily, Math.max(now, task.deadline), false);
            task.status = "pending";
        } else {
            task.status = "done";
        }
    }
}

function compareTasks(left: FocusTask, right: FocusTask): number {
    return left.deadline - right.deadline ||
        priorityRank[right.priority] - priorityRank[left.priority] ||
        right.estimateSeconds - left.estimateSeconds ||
        left.id - right.id;
}

// Returns the matching local scheduled instant, preserving local time through DST.
// The current minute can be immediately due on creation. Resolution always advances.
export function dailyOccurrence(schedule: DailySchedule, now: number, includeCurrentMinute: boolean): number {
    const date = new Date(now * 1000);
    date.setHours(schedule.hour, schedule.minute, 0, 0);
    const comparison = includeCurrentMinute ? Math.floor(now / 60) * 60 : now;
    if (date.getTime() / 1000 < comparison || (!includeCurrentMinute && date.getTime() / 1000 === now)) {
        date.setDate(date.getDate() + 1);
    }
    return date.getTime() / 1000;
}
