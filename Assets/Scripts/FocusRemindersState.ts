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

export const MAX_TASK_TITLE_LENGTH = 48;

const priorityRank: Record<TaskPriority, number> = { Low: 0, Normal: 1, High: 2 };

export class FocusRemindersState {
    private readonly tasks: FocusTask[] = [];
    private nextTaskId = 1;
    private phoneBreakAt: number | null = null;
    private phoneBreakVisible = false;
    private sittingBreakVisible = false;
    private seatedSince: number | null = null;
    private promptedThisSittingSession = false;

    constructor(
        private phoneThreshold = 10,
        private snoozeSeconds = 5,
        private sittingThreshold = 15,
    ) {}

    openPhone(now: number): void {
        this.phoneBreakAt = now + this.phoneThreshold;
    }

    updatePhone(now: number): void {
        if (this.phoneBreakAt !== null && now >= this.phoneBreakAt) {
            this.phoneBreakAt = null;
            this.phoneBreakVisible = true;
        }
    }

    putPhoneAway(): void {
        this.phoneBreakAt = null;
        this.phoneBreakVisible = false;
    }

    dismissBreak(now: number): void {
        if (this.phoneBreakVisible) this.openPhone(now);
        this.phoneBreakVisible = false;
        this.sittingBreakVisible = false;
    }

    isBreakVisible(): boolean {
        return this.phoneBreakVisible || this.sittingBreakVisible;
    }

    isPhoneBreakVisible(): boolean {
        return this.phoneBreakVisible;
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
