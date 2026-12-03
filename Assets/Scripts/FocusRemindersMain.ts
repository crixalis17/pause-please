// Wires the authored UIKit interface to the reminder model and the Preview clock.
// The ui input is the FocusRemindersUI component attached to Focus Reminders UI.
import {
    FocusRemindersUI,
    type FocusRemindersIntent,
    type DeadlineStatus,
    type ReminderRow,
    type ReminderView,
    type TaskEditorView,
    type TaskListView,
} from "./FocusRemindersUI";
import {
    dailyOccurrence,
    FocusRemindersState,
    MAX_TASK_TITLE_LENGTH,
    SAMPLE_APP,
    type DailySchedule,
    type FocusTask,
    type TaskAction,
    type TaskPriority,
} from "./FocusRemindersState";
import {FocusBedroom} from "./FocusBedroom";
import {FocusPhoneScreen} from "./FocusPhoneScreen";

type Panel = "closed" | "list" | "editor";

interface Choice<T> {
    label: string;
    value: T;
}

const PRIORITIES: readonly TaskPriority[] = ["Low", "Normal", "High"];
const ESTIMATES = [5, 10, 15, 30, 60];
const TASK_ACTIONS: readonly TaskAction[] = ["Acknowledge", "Snooze", "Done"];
const TITLE_SUGGESTIONS = ["Stretch notes", "Plan tomorrow", "Sort desk", "Write summary"];
const MINUTES_PER_DAY = 24 * 60;
const CLOSE_DEADLINE_SECONDS = 30 * 60;
const LIST_COMPLETION_COOLDOWN_SECONDS = 0.35;
const DEADLINES: readonly Choice<number>[] = [
    { label: "Now", value: 0 },
    { label: "In 30 min", value: 30 },
    { label: "In 1 hr", value: 60 },
    { label: "In 2 hr", value: 120 },
    { label: "Tomorrow", value: MINUTES_PER_DAY },
];
const DEFAULT_DEADLINE_INDEX = 1;

@component
export class FocusRemindersMain extends BaseScriptComponent {
    @input ui!: FocusRemindersUI;
    @input scrollThresholdSeconds: number = 10;
    @input sittingThresholdSeconds: number = 15;
    @input carryGapSeconds: number = 30;
    @input snoozeSeconds: number = 5;
    @input debugColliders: boolean = false;
    @input bedroom!: FocusBedroom;
    @input
    @allowUndefined
    phoneScreen: FocusPhoneScreen;

    private state!: FocusRemindersState;
    private wallOffset = 0;
    private nextUpdateAt = 0;
    private lastListCompletionAt = -Infinity;
    private started = false;
    private panel: Panel = "closed";
    private editorReturnPanel: Exclude<Panel, "editor"> = "closed";
    private phoneInUse = false;
    private savedTasks = 0;
    private title = "";
    private deadlineIndex = DEFAULT_DEADLINE_INDEX;
    private priorityIndex = 1;
    private estimateIndex = 1;
    private dailyTimeIndex = 0;
    private repeatsDaily = false;
    private keepUntilDone = false;
    private editorError = "";
    private dailyTimes: Choice<number>[] = [];
    private readonly lastView = new Map<string, string>();

    onAwake(): void {
        if (!this.ui || !this.bedroom) {
            print("FocusRemindersMain: wire the UI and bedroom inputs.");
            return;
        }
        this.createEvent("OnStartEvent").bind(() => this.onStart());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    private onStart(): void {
        this.bedroom.initialize();
        this.wallOffset = Date.now() / 1000 - getTime();
        const now = this.now();
        this.state = new FocusRemindersState(
            Math.max(0.1, this.scrollThresholdSeconds),
            Math.max(0, this.carryGapSeconds),
            Math.max(0.1, this.snoozeSeconds),
            Math.max(0.1, this.sittingThresholdSeconds),
        );
        this.ui.onIntent = (intent) => this.handleIntent(intent);
        this.bedroom.blocksMouseLookAt = (point, camera) =>
            !!this.phoneScreen?.capturesDesktopDrag(point) || this.ui.coversDesktopDrag(point, camera);
        if (this.phoneScreen) {
            this.phoneScreen.onScrollInput = () => this.state.recordScroll(SAMPLE_APP, this.now());
            this.phoneScreen.onScrollInterrupted = () => this.state.endScroll(SAMPLE_APP);
        }
        this.started = true;
        this.paint(now);
        if (this.debugColliders) this.showColliders(this.getSceneObject());
    }

    private now(): number {
        return this.wallOffset + getTime();
    }

    private onUpdate(): void {
        if (!this.started) return;
        const now = this.now();
        if (now < this.nextUpdateAt) return;
        this.nextUpdateAt = now + 0.1;
        this.paint(now);
    }

    private handleIntent(intent: FocusRemindersIntent): void {
        const now = this.now();
        switch (intent.type) {
            case "phone":
                this.phoneInUse = !this.phoneInUse;
                this.panel = "closed";
                if (!this.phoneInUse) this.state.putPhoneAway();
                break;
            case "room":
                this.bedroom.advance();
                break;
            case "room-return":
                this.bedroom.walkBack();
                break;
            case "dismiss-break":
                this.state.dismissBreak();
                break;
            case "tasks":
                this.panel = this.panel === "list" ? "closed" : "list";
                break;
            case "complete-from-list":
                // A release can hit a second row while the list is reflowing.
                if (this.panel === "list" && intent.id != null &&
                    now - this.lastListCompletionAt >= LIST_COMPLETION_COOLDOWN_SECONDS) {
                    this.lastListCompletionAt = now;
                    this.state.actOnTask(intent.id, "Done", now);
                }
                break;
            case "add":
                if (this.panel !== "editor") this.beginDraft(now);
                break;
            case "back":
                this.panel = this.panel === "editor" ? this.editorReturnPanel : "closed";
                break;
            case "task-action":
                if (this.phoneInUse && this.panel === "closed" && this.state.isScrollBreakVisible() &&
                    intent.id != null && isTaskAction(intent.value)) {
                    this.state.actOnTask(intent.id, intent.value, now);
                }
                break;
            default:
                if (this.panel === "editor") this.updateDraft(intent, now);
                break;
        }

        this.paint(now);
    }

    private beginDraft(now: number): void {
        this.editorReturnPanel = this.panel === "list" ? "list" : "closed";
        this.title = "";
        this.deadlineIndex = DEFAULT_DEADLINE_INDEX;
        this.priorityIndex = 1;
        this.estimateIndex = 1;
        this.dailyTimes = dailyChoices(now);
        this.dailyTimeIndex = 0;
        this.repeatsDaily = false;
        this.keepUntilDone = false;
        this.editorError = "";
        this.panel = "editor";
    }

    private updateDraft(intent: FocusRemindersIntent, now: number): void {
        const value = intent.value;
        switch (intent.type) {
            case "title":
                if (typeof value === "string") this.title = value.slice(0, MAX_TASK_TITLE_LENGTH);
                this.editorError = "";
                break;
            case "suggest-title":
                this.title = typeof value === "string" && value.trim() ?
                    value.slice(0, MAX_TASK_TITLE_LENGTH) : TITLE_SUGGESTIONS[this.savedTasks % TITLE_SUGGESTIONS.length];
                this.editorError = "";
                break;
            case "deadline":
                if (this.repeatsDaily) {
                    this.dailyTimeIndex = chooseIndex(this.dailyTimes, this.dailyTimeIndex, value);
                } else {
                    this.deadlineIndex = chooseIndex(DEADLINES, this.deadlineIndex, value);
                }
                break;
            case "priority":
                this.priorityIndex = chooseIndex(PRIORITIES.map((priority) => ({ label: priority, value: priority })),
                    this.priorityIndex, value);
                break;
            case "estimate":
                this.estimateIndex = chooseIndex(ESTIMATES.map((seconds) => ({ label: duration(seconds), value: seconds })),
                    this.estimateIndex, value);
                break;
            case "daily":
                this.repeatsDaily = !this.repeatsDaily;
                break;
            case "required":
                if (this.repeatsDaily) this.keepUntilDone = !this.keepUntilDone;
                break;
            case "save":
                this.saveDraft(now);
                break;
        }
    }

    private saveDraft(now: number): void {
        const title = this.title.trim();
        if (!title) {
            this.editorError = "Enter a title.";
            return;
        }
        const daily = this.draftDailySchedule();
        this.state.addTask({
            title,
            deadline: daily ? dailyOccurrence(daily, now, true) : deadlineAt(DEADLINES[this.deadlineIndex].value, now),
            priority: PRIORITIES[this.priorityIndex],
            estimateSeconds: ESTIMATES[this.estimateIndex],
            daily,
        });
        this.savedTasks++;
        this.panel = this.editorReturnPanel;
    }

    private draftDailySchedule(): DailySchedule | undefined {
        return this.repeatsDaily
            ? clockSchedule(this.dailyTimes[this.dailyTimeIndex].value, this.keepUntilDone)
            : undefined;
    }

    private paint(now: number): void {
        this.phoneScreen?.setInputEnabled(this.phoneInUse && this.panel === "closed");
        if (this.didChange("phone-in-use", this.phoneInUse)) {
            this.bedroom.setPhoneVisible(this.phoneInUse);
            this.ui.setPhoneInUse(this.phoneInUse);
        }
        const navigation = this.bedroom.readNavigation();
        if (this.didChange("navigation", navigation)) this.ui.setNavigation(navigation);

        this.state.updateSitting(this.bedroom.isSeated(), getTime());
        const breakVisible = this.state.isBreakVisible();
        this.phoneScreen?.setPlaybackEnabled(this.phoneInUse && this.panel === "closed" && !breakVisible);
        const bedside = breakVisible && !this.phoneInUse && this.panel === "closed";
        const reminders: ReminderView = {
            breakVisible,
            bedside,
            tasks: breakVisible && this.state.isScrollBreakVisible()
                ? this.state.readDueTasks(now).map((task) => this.row(task, now))
                : [],
        };
        if (this.didChange("reminders", reminders)) {
            this.ui.setReminderState(reminders, bedside ? this.bedroom.getRoomAnchor() : null);
        }

        const active = this.state.readActiveTask();
        const { due, upcoming } = this.state.readPendingTasks(now);
        const pendingCount = due.length + (active ? 1 : 0);
        const high = active?.priority === "High" || due.some((task) => task.priority === "High");
        if (this.didChange("notifications", [pendingCount, high])) this.ui.setNotifications(pendingCount, high);
        const list: TaskListView = {
            open: this.panel === "list",
            active: active ? this.row(active, now, true) : null,
            due: this.panel === "list" ? due.map((task) => this.row(task, now, true)) : [],
            upcoming: this.panel === "list" ? upcoming.map((task) => this.row(task, now, true)) : [],
        };
        if (this.didChange("list", list)) this.ui.setTaskList(list);

        const daily = this.draftDailySchedule();
        const deadline = daily ? dailyOccurrence(daily, now, true) : deadlineAt(DEADLINES[this.deadlineIndex].value, now);
        const editor: TaskEditorView = {
            open: this.panel === "editor",
            title: this.title,
            deadline: this.repeatsDaily ? this.dailyTimes[this.dailyTimeIndex].label : DEADLINES[this.deadlineIndex].label,
            deadlineStatus: deadlineStatus(deadline, now),
            priority: PRIORITIES[this.priorityIndex],
            estimate: duration(ESTIMATES[this.estimateIndex]),
            daily: this.repeatsDaily,
            required: this.repeatsDaily && this.keepUntilDone,
            error: this.editorError,
        };
        if (this.didChange("editor", editor)) this.ui.setTaskEditor(editor);
    }

    private row(task: FocusTask, now: number, inTaskList = false): ReminderRow {
        const snoozing = task.snoozedUntil != null && task.snoozedUntil > now;
        const estimate = duration(task.estimateSeconds);
        const priorityDetail = inTaskList ? "" : `${task.priority} · `;
        let detail = `${priorityDetail}${estimate} · Deadline ${formatTime(task.deadline)}`;
        if (task.daily) {
            const deadline = new Date(task.deadline * 1000);
            const today = new Date(now * 1000);
            const date = inTaskList && deadline.toDateString() !== today.toDateString()
                ? `${deadline.getMonth() + 1}/${deadline.getDate()}`
                : "Daily";
            detail = `${date} ${formatTime(task.deadline)} · ${priorityDetail}${estimate}`;
            if (task.daily.required) detail += " · Required";
        }
        if (task.status === "active") {
            const remaining = (task.timerEndsAt ?? now) - now;
            detail = remaining > 0 ? `Time left ${countdown(remaining)}` : "ETA reached";
            if (snoozing) detail = `Snoozed · ${countdown(task.snoozedUntil! - now)}`;
        } else if (snoozing) {
            detail = `Snoozed · ${detail}`;
        }
        return {
            id: task.id,
            title: task.title,
            detail,
            priority: task.priority,
            deadlineStatus: deadlineStatus(task.deadline, now),
            actions: inTaskList ? (task.daily && task.deadline > now ? [] : ["Done"]) : this.state.readActions(task, now),
        };
    }

    private didChange(key: string, view: unknown): boolean {
        const serialized = JSON.stringify(view);
        if (this.lastView.get(key) === serialized) return false;
        this.lastView.set(key, serialized);
        return true;
    }

    private showColliders(object: SceneObject): void {
        const collider = object.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
        if (collider) collider.debugDrawEnabled = true;
        for (let child = 0; child < object.getChildrenCount(); child++) {
            this.showColliders(object.getChild(child));
        }
    }
}

function deadlineStatus(deadline: number, now: number): DeadlineStatus {
    const remaining = deadline - now;
    if (remaining <= 0) return "Due now";
    return remaining <= CLOSE_DEADLINE_SECONDS ? "Due soon" : "Later";
}

function isTaskAction(value: string | number | undefined): value is TaskAction {
    return TASK_ACTIONS.some((action) => action === value);
}

function chooseIndex<T>(choices: readonly Choice<T>[], current: number, value: string | number | undefined): number {
    if (value == null) return (current + 1) % choices.length;
    const requested = choices.findIndex((choice) => choice.label === value || choice.value === value);
    return requested < 0 ? current : requested;
}

function deadlineAt(minutes: number, now: number): number {
    if (minutes !== MINUTES_PER_DAY) return now + minutes * 60;
    const tomorrow = new Date(now * 1000);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.getTime() / 1000;
}

function dailyChoices(now: number): Choice<number>[] {
    const date = new Date(now * 1000);
    const minutes = date.getHours() * 60 + date.getMinutes();
    return [minutes, (minutes + 60) % MINUTES_PER_DAY, (minutes + 120) % MINUTES_PER_DAY,
        9 * 60, 13 * 60, 18 * 60, 21 * 60]
        .filter((minute, index, choices) => choices.indexOf(minute) === index)
        .map((minute) => ({ label: clockLabel(Math.floor(minute / 60), minute % 60), value: minute }));
}

function clockSchedule(minutes: number, required: boolean): DailySchedule {
    return { hour: Math.floor(minutes / 60), minute: minutes % 60, required };
}

function formatTime(timestamp: number): string {
    const time = new Date(timestamp * 1000);
    return clockLabel(time.getHours(), time.getMinutes());
}

function clockLabel(hour: number, minute: number): string {
    return `${twoDigits(hour)}:${twoDigits(minute)}`;
}

function countdown(seconds: number): string {
    const rounded = Math.ceil(seconds);
    return `${twoDigits(Math.floor(rounded / 60))}:${twoDigits(rounded % 60)}`;
}

function twoDigits(value: number): string {
    return String(value).padStart(2, "0");
}

function duration(seconds: number): string {
    return seconds === 60 ? "1 min" : `${seconds} sec`;
}
