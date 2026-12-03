// Presents the authored phone and its reminder surfaces using UIKit.
// The controller supplies view snapshots and receives user intent.
// All four surfaces share the exact authored host names, layout helpers and
// intent routing, so this view keeps their related widget bindings together.
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent, TextAlignment, TextSizing} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {TextInputComponentManager} from "UIKit.lspkg/Scripts/Components/TextInput/TextInputComponentManager"
import {TextInputField} from "UIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import {RoundedRectangle, RoundedRectBlendMode, type GradientParameters} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {RoundedRectangleVisual} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleVisual"
import type {BedroomNavigation} from "./FocusBedroom"
import {MAX_TASK_TITLE_LENGTH, type TaskPriority} from "./FocusRemindersState"

export type FocusRemindersIntent = {type: string; value?: string | number; id?: number}
export type DeadlineStatus = "Due now" | "Due soon" | "Later"
export type ReminderRow = {id: number; title: string; detail: string; priority: TaskPriority; deadlineStatus: DeadlineStatus; actions: string[]}
export type ReminderView = {breakVisible: boolean; bedside: boolean; tasks: ReminderRow[]}
export type TaskListView = {open: boolean; active: ReminderRow | null; due: ReminderRow[]; upcoming: ReminderRow[]}
type TaskListTab = "due" | "upcoming"
export type TaskEditorView = {
  open: boolean
  title: string
  deadline: string
  deadlineStatus: DeadlineStatus
  priority: TaskPriority
  estimate: string
  daily: boolean
  required: boolean
  error: string
}

type Control = {host: SceneObject; label: ElementContent; visual: RoundedRectangleVisual}
type StatusColors = {text: vec4; fill: vec4; hover: vec4}
type TaskStatusLabels = {priority: ElementContent; deadline: ElementContent}
type ActionControl = {action: string; control: Control}
type Surface = {host: SceneObject; layout: FlexLayout}
type GlassBacking = {host: SceneObject; material: Material; height: number; corner: number; warmth: number}
type TextRole = "body" | "title" | "muted" | "accent" | "status"

const PANEL_WIDTH = 25
const CONTENT_WIDTH = 23.6
const BUTTON_HEIGHT = 2.35
const PREVIEW_KEY_HEIGHT = 1.45
const PREVIEW_KEY_ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"]
const PREVIEW_KEY_FADE_SECONDS = 0.24
const PREVIEW_KEY_FLASH = new vec4(0.43, 0.70, 1, 0.84)
const PREVIEW_CARET_BLINK_SECONDS = 0.5
const TASK_TITLE_PLACEHOLDER = "Task title"
const FOCUSED_EMPTY_TITLE = "\u00a0" // A blank glyph gives the caret a measurable insertion point.
const LIST_GAP = 0.35
const LIST_TOP_PADDING = 0.6
const BACKLOG_GAP = 0.26
const TAB_HEIGHT = 2.75
const TASK_ROW_HEIGHT = 2.42
const EMPTY_ROW_HEIGHT = 1.12
const PAGE_HEIGHT = 1.95
const ROWS_PER_PAGE = 3
const ACTIONS = ["Acknowledge", "Snooze", "Done"] as const
const ACTION_LABELS = {Acknowledge: "Start task", Snooze: "Snooze", Done: "Done"}
const RED = {text: new vec4(1, 0.65, 0.65, 1), fill: new vec4(0.49, 0.11, 0.14, 0.82), hover: new vec4(0.55, 0.15, 0.18, 0.90)}
const AMBER = {text: new vec4(1, 0.84, 0.48, 1), fill: new vec4(0.42, 0.28, 0.07, 0.82), hover: new vec4(0.48, 0.32, 0.10, 0.90)}
const GREEN = {text: new vec4(0.64, 0.95, 0.73, 1), fill: new vec4(0.09, 0.32, 0.18, 0.82), hover: new vec4(0.12, 0.38, 0.22, 0.90)}
const PRIORITY_COLORS = {High: RED, Normal: AMBER, Low: GREEN}
const DEADLINE_COLORS = {"Due now": RED, "Due soon": AMBER, Later: GREEN}
const PALETTE = {
  text: new vec4(0.97, 0.99, 1, 1),
  muted: new vec4(0.75, 0.83, 0.9, 1),
  accent: new vec4(0.68, 0.88, 1, 1),
  panelEdge: new vec4(0.86, 0.94, 1, 0.86),
  breakPanel: new vec4(0.20, 0.16, 0.14, 0.84),
  breakEdge: new vec4(1, 0.84, 0.69, 0.88),
  badge: new vec4(0.50, 0.25, 0.13, 0.96),
  quiet: new vec4(0.66, 0.79, 0.94, 0.13),
  matte: new vec4(0.09, 0.13, 0.20, 0.36),
  matteEdge: new vec4(0.75, 0.86, 0.98, 0.15),
  selected: new vec4(0.31, 0.62, 0.92, 0.50),
  primary: new vec4(0.18, 0.40, 0.67, 0.86),
  hover: new vec4(0.50, 0.74, 0.98, 0.50),
  hoverGlint: new vec4(0.82, 0.94, 1, 0.48),
  press: new vec4(0.24, 0.53, 0.87, 0.78),
  launcher: new vec4(0.13, 0.19, 0.29, 0.63),
  rim: new vec4(0.80, 0.91, 1, 0.44),
}

@component
export class FocusRemindersUI extends BaseScriptComponent {
  @input
  @allowUndefined
  private font: Font

  public onIntent: ((intent: FocusRemindersIntent) => void) | null = null

  private reminderStack: Surface
  private reminderHome: {position: vec3; rotation: quat; scale: vec3}
  private taskList: Surface
  private taskListBacking: GlassBacking
  private glassMaterial: Material
  private glassMesh: RenderMesh
  private backlog: Surface
  private editor: Surface
  private bell: Control
  private bellIcon: Texture
  private highBellIcon: Texture
  private phoneToggle: Control
  private badge: Surface
  private badgeLabel: ElementContent
  private navigation: Surface
  private move: Control
  private walkBack: Control
  private phoneInUse = false
  private breakPrompt: Surface
  private priorityGroup: Surface
  private priorityHeading: ElementContent
  private reminderSelectors: Control[] = []
  private reminderTitle: ElementContent
  private reminderDetail: ElementContent
  private reminderActions: ActionControl[] = []
  private activeGroup: Surface
  private activeLabel: ElementContent
  private activeStatus: TaskStatusLabels
  private backlogTitle: ElementContent
  private dueTab: Control
  private upcomingTab: Control
  private selectedTab: TaskListTab = "due"
  private backlogRows: {surface: Surface; title: ElementContent; detail: ElementContent; status: TaskStatusLabels; done: Control}[] = []
  private backlogPages: Surface
  private backlogPageLabel: ElementContent
  private backlogPrevious: Control
  private backlogNext: Control
  private titleField: TextInputField
  private previewKeyboard?: Surface
  private previewCaret?: RoundedRectangle
  private previewCaretNeedsLayout = false
  private previewCaretLayoutDelay = 0
  private previewCaretBlinkStart = 0
  private previewKeyboardShift = false
  private previewLetterKeys: {letter: string; control: Control}[] = []
  private readonly previewKeyFlashes = new Map<RoundedRectangleVisual, {restingColor: vec4; startedAt: number}>()
  private editorControls: SceneObject[] = []
  private deadline: Control
  private priority: Control
  private estimate: Control
  private daily: Control
  private required: Control
  private editorHeading: ElementContent

  private reminderView: ReminderView = {breakVisible: false, bedside: false, tasks: []}
  private listView: TaskListView = {open: false, active: null, due: [], upcoming: []}
  private editorOpen = false
  private selectedId: number | null = null
  private backlogPage = 0
  private lastTitle = ""
  private settingTitle = false
  private readonly labelWeights = new Map<ElementContent, number>()

  public onAwake(): void {
    const root = this.getSceneObject()
    this.glassMaterial = requireAsset("../Glass/Backdrop Glass.mat") as Material
    this.glassMesh = createGlassMesh()
    this.buildTasksLauncher(this.child(root, "Tasks Launcher"))
    this.buildNavigation(this.child(root, "Room Controls"))
    this.buildReminders(this.child(root, "Reminder Stack"))
    this.buildList(this.child(root, "Task List"))
    this.buildEditor(this.child(root, "Task Editor"))
    this.renderVisibility()
  }

  public coversDesktopDrag(point: vec2, camera: Camera): boolean {
    return [this.taskList, this.editor, this.breakPrompt, this.priorityGroup].some(({host, layout}) => {
      if (!host.isEnabledInHierarchy) return false
      const transform = host.getTransform().getWorldTransform()
      const topLeft = camera.worldSpaceToScreenSpace(transform.multiplyPoint(new vec3(-PANEL_WIDTH / 2, layout.height / 2, 0)))
      const visibleHeight = host === this.taskList.host ? this.taskListBacking.height : layout.height
      const bottomRight = camera.worldSpaceToScreenSpace(transform.multiplyPoint(
        new vec3(PANEL_WIDTH / 2, layout.height / 2 - visibleHeight, 0)))
      return point.x >= topLeft.x && point.x <= bottomRight.x && point.y >= topLeft.y && point.y <= bottomRight.y
    })
  }

  public setPhoneInUse(inUse: boolean): void {
    this.phoneInUse = inUse
    this.phoneToggle.visual.baseDefaultColor = inUse ? PALETTE.primary : PALETTE.launcher
    this.renderVisibility()
  }

  public setNotifications(count: number, hasHighPriority: boolean): void {
    this.bell.label.leadingIcon = hasHighPriority ? this.highBellIcon : this.bellIcon
    this.badge.host.enabled = count > 0
    this.updateText(this.badgeLabel, count > 99 ? "99+" : String(count))
  }

  public setNavigation(navigation: BedroomNavigation): void {
    this.updateText(this.move.label, navigation.label)
    this.walkBack.host.enabled = navigation.canWalkBack
    this.navigation.layout.refreshChildren()
    this.renderVisibility()
  }

  public setReminderState(view: ReminderView, bedsideRoom: SceneObject | null): void {
    const host = this.reminderStack.host
    const hud = this.getSceneObject()
    if (bedsideRoom && !this.reminderView.bedside) {
      host.setParentPreserveWorldTransform(bedsideRoom)
    } else if (!bedsideRoom && this.reminderView.bedside) {
      host.setParent(hud)
      const transform = host.getTransform()
      transform.setLocalPosition(this.reminderHome.position)
      transform.setLocalRotation(this.reminderHome.rotation)
      transform.setLocalScale(this.reminderHome.scale)
    }
    this.reminderView = view
    this.renderReminders()
    this.renderVisibility()
  }

  public setTaskList(view: TaskListView): void {
    if (!this.listView.open && view.open) {
      this.selectedTab = "due"
      this.backlogPage = 0
    }
    this.listView = view
    this.renderList()
    this.renderVisibility()
  }

  public setTaskEditor(view: TaskEditorView): void {
    if (this.editorOpen && !view.open) {
      this.showPreviewKeyboard(false)
      this.titleField.editMode(false)
    }
    this.editorOpen = view.open
    this.renderVisibility()
    if (!view.open) return
    if (view.title !== this.lastTitle) {
      this.settingTitle = true
      this.lastTitle = view.title
      this.titleField.text = view.title
      this.settingTitle = false
    }
    this.updateText(this.editorHeading, view.error || "Add task")
    this.updateText(this.deadline.label, (view.daily ? "Daily time " : "Deadline ") + view.deadline)
    this.updateText(this.priority.label, "Priority " + view.priority)
    this.tintEditorControl(this.deadline, DEADLINE_COLORS[view.deadlineStatus])
    this.tintEditorControl(this.priority, PRIORITY_COLORS[view.priority])
    this.updateText(this.estimate.label, "Estimate " + view.estimate)
    this.updateText(this.daily.label, view.daily ? "Repeat daily" : "One time")
    if (this.required.host.enabled !== view.daily) {
      this.required.host.enabled = view.daily
      this.refresh(this.editor.host, "Task Options")
    }
    this.updateText(this.required.label, view.required ? "Keep until Done" : "Can skip")
  }

  private buildTasksLauncher(host: SceneObject): void {
    this.bellIcon = requireAsset("../Icons/notifications.png") as Texture
    this.highBellIcon = requireAsset("../Icons/notifications_hexffad9e.png") as Texture
    const phoneIcon = requireAsset("../Icons/mobile.png") as Texture
    const addIcon = requireAsset("../Icons/add_circle.png") as Texture
    const rail = this.panel(host, 8.45, 0.56)
    this.bell = this.iconButton(rail, this.child(host, "Tasks"), this.bellIcon, () => this.emit("tasks"))
    this.phoneToggle = this.iconButton(rail, this.add(host, "Use Phone"), phoneIcon, () => this.emit("phone"))
    this.iconButton(rail, this.add(host, "New Task"), addIcon, () => this.emit("add"))

    const badgeHost = this.add(this.bell.host, "Pending Tasks Badge")
    badgeHost.getTransform().setLocalPosition(new vec3(1.03, 0.82, 0.62))
    this.plate(badgeHost, 1.55, 1.27, PALETTE.badge, PALETTE.breakEdge, 0.55, -0.20)
    this.badge = this.layout(badgeHost, 1.55, 1.25, FlexDirection.Column, 0, FlexJustify.Center)
    this.badgeLabel = this.label(this.badge, "Pending Tasks Count", "", 1.2, 1.0)
    this.badgeLabel.textAlignment = TextAlignment.Center
    badgeHost.enabled = false
  }

  private iconButton(parent: Surface, host: SceneObject, icon: Texture, action: () => void): Control {
    const control = this.button(parent, host, "", 3.18, action, false, 32, BUTTON_HEIGHT, new vec3(3.8, 2.65, 7))
    control.visual.baseDefaultColor = PALETTE.launcher
    control.label.leadingIcon = icon
    control.label.leadingIconSize = 1.68
    return control
  }

  private buildNavigation(host: SceneObject): void {
    new CanvasController(host).ensure(new vec2(24, 4))
    this.navigation = this.layout(host, 24, 4, FlexDirection.Row, 0.55, FlexJustify.Center)
    this.move = this.button(this.navigation, this.add(host, "Room Move"), "Walk to bed", 9.2, () => this.emit("room"), true)
    this.walkBack = this.button(this.navigation, this.add(host, "Room Return"), "Walk back", 8.6, () => this.emit("room-return"))
    this.walkBack.host.enabled = false
  }

  private buildReminders(host: SceneObject): void {
    const transform = host.getTransform()
    this.reminderHome = {
      position: transform.getLocalPosition(),
      rotation: transform.getLocalRotation(),
      scale: transform.getLocalScale(),
    }
    this.reminderStack = this.panel(host, 15.2, 0.42)

    const breakHost = this.child(host, "Break Prompt")
    this.glassPlate(breakHost, 3.45, 1.6, 1)
    this.breakPrompt = this.layout(breakHost, CONTENT_WIDTH, 3.45, FlexDirection.Row, 0.6, FlexJustify.Center)
    this.cell(this.reminderStack, breakHost, PANEL_WIDTH, 3.45)
    const breakCopyObject = this.add(breakHost, "Break Copy")
    const breakCopy = this.layout(breakCopyObject, 15.8, 2.9, FlexDirection.Column, 0.08, FlexJustify.Center)
    this.cell(this.breakPrompt, breakCopyObject, 15.8, 2.9)
    this.label(breakCopy, "Break Title", "Take a break", 15.8, 1.35, "title")
    this.label(breakCopy, "Break Message", "Stretch or take a short walk.", 15.8, 1.15)
    this.button(this.breakPrompt, this.add(breakHost, "Dismiss Break"), "Dismiss", 6.1, () => this.emit("dismiss-break"))

    const priorityHost = this.child(host, "Priority Reminders")
    const priorityHeight = 9.0
    this.glassPlate(priorityHost, priorityHeight)
    this.priorityGroup = this.layout(priorityHost, CONTENT_WIDTH, priorityHeight, FlexDirection.Column, 0.10, FlexJustify.Center)
    this.cell(this.reminderStack, priorityHost, PANEL_WIDTH, priorityHeight)
    const heading = this.row(this.priorityGroup, "Priority Header", 23.0, false, 1.55)
    heading.layout.justifyContent = FlexJustify.Start
    this.priorityHeading = this.label(heading, "Priority Heading", "Due now", 17.5, 1.35, "accent")
    const next = this.button(heading, this.add(heading.host, "Reminder Next"), "Next", 4.6,
      () => this.nextReminder(), false, 33, 1.55)
    this.reminderActions.push({action: "Next", control: next})

    const reminderButtonHeight = 2.13
    const choices = this.row(this.priorityGroup, "Priority Order", 22.2, false, reminderButtonHeight)
    for (let index = 0; index < ROWS_PER_PAGE; index++) {
      this.reminderSelectors.push(this.button(
        choices, this.add(choices.host, "Priority Task " + (index + 1)), "", 7.1,
        () => this.selectReminder(index), false, 32, reminderButtonHeight
      ))
    }

    const selectedCard = this.add(this.priorityGroup.host, "Selected Task Card")
    this.plate(selectedCard, CONTENT_WIDTH, 2.75, PALETTE.matte, PALETTE.matteEdge, 1.1, -0.27)
    const selectedCopy = this.layout(selectedCard, CONTENT_WIDTH, 2.75, FlexDirection.Column, 0, FlexJustify.Center)
    this.cell(this.priorityGroup, selectedCard, CONTENT_WIDTH, 2.75)
    this.reminderTitle = this.label(selectedCopy, "Selected Task Title", "", 21.5, 1.45, "title")
    this.reminderDetail = this.label(selectedCopy, "Reminder Details", "", 21.5, 1.12, "muted")
    const actions = this.row(this.priorityGroup, "Reminder Actions", 22.6, false, reminderButtonHeight)
    actions.layout.justifyContent = FlexJustify.Start
    const widths = {Acknowledge: 7.4, Snooze: 4.7, Done: 4.6}
    for (const action of ACTIONS) {
      const control = this.button(
        actions, this.add(actions.host, "Reminder " + action), ACTION_LABELS[action], widths[action],
        () => {
          if (this.selectedId !== null) this.emit("task-action", action, this.selectedId)
        },
        action === "Acknowledge", 35, reminderButtonHeight
      )
      this.reminderActions.push({action, control})
    }
  }

  private buildList(host: SceneObject): void {
    const listHeight = 19.3
    this.taskList = this.panel(host, listHeight, LIST_GAP)
    this.taskList.layout.justifyContent = FlexJustify.Start
    this.taskList.layout.paddingTop = LIST_TOP_PADDING
    this.taskListBacking = this.glassPlate(host, listHeight)

    const header = this.row(this.taskList, "Task List Header", CONTENT_WIDTH, true)
    this.label(header, "Task List Title", "Tasks", 10.6, 1.6, "title")
    this.button(header, this.add(header.host, "Add Task"), "+ Add task", 7.0, () => this.emit("add"), true)
    this.button(header, this.add(header.host, "Close Tasks"), "Close", 4.5, () => this.emit("tasks"))

    const activeHost = this.child(host, "Active Task")
    this.plate(activeHost, CONTENT_WIDTH, BUTTON_HEIGHT, PALETTE.matte, PALETTE.rim, 1.0, -0.27)
    this.activeGroup = this.layout(activeHost, CONTENT_WIDTH, BUTTON_HEIGHT, FlexDirection.Row, 0.35, FlexJustify.Center)
    this.cell(this.taskList, activeHost, CONTENT_WIDTH, BUTTON_HEIGHT)
    this.activeLabel = this.label(this.activeGroup, "Active Task Details", "", 11.8, 2.0, "accent")
    this.activeStatus = this.buildTaskStatus(this.activeGroup, "Active Task", BUTTON_HEIGHT)
    this.button(this.activeGroup, this.add(activeHost, "Active Done"), "Done", 4.8, () => {
      if (this.listView.active) this.emit("complete-from-list", undefined, this.listView.active.id)
    }, true)

    const backlog = this.child(host, "Backlog")
    const rows = this.backlog = this.layout(backlog, CONTENT_WIDTH, 13.0, FlexDirection.Column, BACKLOG_GAP, FlexJustify.Start)
    this.cell(this.taskList, backlog, CONTENT_WIDTH, 13.0)
    const tabs = this.row(rows, "Task List Tabs", CONTENT_WIDTH, false, TAB_HEIGHT)
    this.dueTab = this.button(tabs, this.add(tabs.host, "Due Tasks Tab"), "Due", 11.5,
      () => this.selectTaskListTab("due"), false, 43, TAB_HEIGHT)
    this.upcomingTab = this.button(tabs, this.add(tabs.host, "Upcoming Tasks Tab"), "Upcoming", 11.5,
      () => this.selectTaskListTab("upcoming"), false, 43, TAB_HEIGHT)
    this.backlogTitle = this.label(rows, "Backlog Heading", "", 22.5, EMPTY_ROW_HEIGHT, "muted")
    const rowHeight = TASK_ROW_HEIGHT
    for (let index = 0; index < ROWS_PER_PAGE; index++) {
      const row = this.row(rows, "Backlog Row " + (index + 1), CONTENT_WIDTH, false, rowHeight)
      this.plate(row.host, CONTENT_WIDTH, rowHeight, PALETTE.matte, PALETTE.matteEdge, 1.15, -0.27)
      const done = this.button(row, this.add(row.host, "Backlog Done " + (index + 1)), "○", 2.7, () => {
        const task = this.listView[this.selectedTab][this.backlogPage * ROWS_PER_PAGE + index]
        if (task) this.emit("complete-from-list", undefined, task.id)
      }, false, 36, 1.95)
      done.label.textColorOverride = PALETTE.accent
      const copyObject = this.add(row.host, "Backlog Copy")
      const copy = this.layout(copyObject, 13.9, rowHeight, FlexDirection.Column, 0, FlexJustify.Center)
      this.cell(row, copyObject, 13.9, rowHeight)
      const title = this.label(copy, "Backlog Task " + (index + 1), "", 13.9, 1.18)
      const detail = this.label(copy, "Backlog Detail " + (index + 1), "", 13.9, 1.04, "muted")
      const status = this.buildTaskStatus(row, "Backlog " + (index + 1), rowHeight)
      this.backlogRows.push({surface: row, title, detail, status, done})
    }
    const pages = this.backlogPages = this.row(rows, "Backlog Pages", CONTENT_WIDTH, false, PAGE_HEIGHT)
    pages.layout.justifyContent = FlexJustify.Start
    this.backlogPrevious = this.button(pages, this.add(pages.host, "Backlog Previous"), "Previous", 5.0,
      () => this.changeBacklogPage(-1), false, 31, PAGE_HEIGHT)
    this.backlogPageLabel = this.label(pages, "Backlog Page", "", 3.0, 1.3, "muted")
    this.backlogNext = this.button(pages, this.add(pages.host, "Backlog Next"), "Next", 4.4,
      () => this.changeBacklogPage(1), false, 36, PAGE_HEIGHT)
  }

  private buildTaskStatus(parent: Surface, name: string, height: number): TaskStatusLabels {
    const width = 5.8
    const host = this.add(parent.host, name + " Status")
    const status = this.layout(host, width, height, FlexDirection.Column, 0.04, FlexJustify.Center)
    this.cell(parent, host, width, height)
    const priority = this.label(status, name + " Priority", "", width, 0.98, "status")
    const deadline = this.label(status, name + " Deadline Status", "", width, 0.98, "status")
    priority.textAlignment = deadline.textAlignment = TextAlignment.Right
    return {priority, deadline}
  }

  private renderTaskStatus(labels: TaskStatusLabels, task: ReminderRow): void {
    this.updateText(labels.priority, task.priority)
    this.updateText(labels.deadline, task.deadlineStatus)
    labels.priority.textColorOverride = PRIORITY_COLORS[task.priority].text
    labels.deadline.textColorOverride = DEADLINE_COLORS[task.deadlineStatus].text
  }

  private tintEditorControl(control: Control, colors: StatusColors): void {
    control.visual.baseDefaultColor = colors.fill
    control.visual.hoveredBaseType = "Color"
    control.visual.baseHoveredColor = colors.hover
    control.visual.baseTriggeredColor = colors.fill
    control.label.textColorOverride = colors.text
  }

  private buildEditor(host: SceneObject): void {
    const editorHeight = 13
    this.editor = this.panel(host, editorHeight)
    this.glassPlate(host, editorHeight)

    this.editorHeading = this.label(this.editor, "Task Editor Heading", "Add task", CONTENT_WIDTH, 1.65, "title", true)
    const titleHost = this.child(host, "Task Title")
    this.titleField = titleHost.createComponent(TextInputField.getTypeName()) as TextInputField
    this.titleField.size = new vec3(CONTENT_WIDTH, BUTTON_HEIGHT, 1)
    this.titleField.placeholderText = TASK_TITLE_PLACEHOLDER
    this.titleField.fontSize = 38
    this.titleField.actionSlot = "none"
    if (this.font) this.titleField.fontFamily = this.font
    this.titleField.initialize()
    this.titleField.onTextChanged.add((title) => {
      if (!this.settingTitle) this.updateTitleFromInput(title)
    })
    const inPreview = global.deviceInfoSystem.isEditor()
    if (inPreview) {
      const inputManager = TextInputComponentManager.getInstance()
      // Cancel the native request queued by UIKit before it takes Preview's hardware keys.
      this.titleField.onTriggerUp.add(() => {
        inputManager.cancelFocusRequest(this.titleField)
        if (this.editorOpen) this.showPreviewKeyboard(true)
      })
      this.createEvent("KeyPressEvent").bind((event) => this.onPreviewTitleKey(event))
      const caretHost = this.add(this.titleField.textComponent.getSceneObject(), "Preview Title Caret")
      const caret = caretHost.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      caret.backgroundColor = PALETTE.text
      caret.border = false
      caretHost.enabled = false
      this.previewCaret = caret
      this.createEvent("LateUpdateEvent").bind(() => this.updatePreviewCaret())
    }
    this.cell(this.editor, titleHost, CONTENT_WIDTH, BUTTON_HEIGHT)

    const schedule = this.row(this.editor, "Task Schedule", CONTENT_WIDTH, true)
    this.deadline = this.button(schedule, this.add(schedule.host, "Deadline"), "Deadline Now", 12.0, () => this.emit("deadline"))
    this.priority = this.button(schedule, this.add(schedule.host, "Priority"), "Priority Normal", 10.8, () => this.emit("priority"))

    const options = this.row(this.editor, "Task Options", CONTENT_WIDTH, true)
    this.estimate = this.button(options, this.add(options.host, "Estimate"), "Estimate 10s", 8.0, () => this.emit("estimate"))
    this.daily = this.button(options, this.add(options.host, "Daily"), "One time", 6.7, () => this.emit("daily"))
    this.required = this.button(options, this.add(options.host, "Required"), "Keep until Done", 7.6, () => this.emit("required"))

    const actions = this.row(this.editor, "Task Editor Actions", CONTENT_WIDTH, true)
    this.button(actions, this.add(actions.host, "Back"), "Back", 8.5, () => this.emit("back"))
    this.button(actions, this.add(actions.host, "Save Task"), "Save task", 12.5, () => this.emit("save"), true)
    if (inPreview) {
      this.editorControls = [schedule.host, options.host, actions.host]
      this.buildPreviewKeyboard()
    }
  }

  private buildPreviewKeyboard(): void {
    const gap = 0.16
    const height = (PREVIEW_KEY_ROWS.length + 1) * PREVIEW_KEY_HEIGHT + PREVIEW_KEY_ROWS.length * gap
    const host = this.add(this.editor.host, "Preview Keyboard")
    const keyboard = this.layout(host, CONTENT_WIDTH, height, FlexDirection.Column, gap, FlexJustify.Center)
    this.previewKeyboard = keyboard
    this.cell(this.editor, host, CONTENT_WIDTH, height)

    for (const [index, keys] of PREVIEW_KEY_ROWS.entries()) {
      const row = this.row(keyboard, "Preview Keyboard Row " + (index + 1), CONTENT_WIDTH, false, PREVIEW_KEY_HEIGHT)
      for (const key of keys) {
        const isLetter = index > 0
        const control = this.previewKey(row, key, 2, () => {
          this.applyPreviewTitleKey(isLetter && this.previewKeyboardShift ? key.toUpperCase() : key)
          if (isLetter && this.previewKeyboardShift) this.setPreviewKeyboardShift(false)
        })
        if (isLetter) this.previewLetterKeys.push({letter: key, control})
      }
    }

    const actions = this.row(keyboard, "Preview Keyboard Actions", CONTENT_WIDTH, false, PREVIEW_KEY_HEIGHT)
    this.previewKey(actions, "Shift", 3.4, () => this.setPreviewKeyboardShift(!this.previewKeyboardShift))
    this.previewKey(actions, "-", 1.8, () => this.applyPreviewTitleKey("-"))
    this.previewKey(actions, "Space", 6.8, () => this.applyPreviewTitleKey(" "))
    this.previewKey(actions, "Delete", 4.2, () => this.applyPreviewTitleKey(null))
    this.previewKey(actions, "Done", 3.6, () => this.showPreviewKeyboard(false), true)
    this.createEvent("UpdateEvent").bind(() => this.fadePreviewKeys())
    this.showPreviewKeyboard(false)
  }

  private previewKey(parent: Surface, name: string, width: number, action: () => void, primary = false): Control {
    const restingColor = primary ? PALETTE.primary : PALETTE.quiet
    const control = this.button(parent, this.add(parent.host, "Preview Key " + name), name, width, () => {
      this.previewKeyFlashes.set(control.visual, {restingColor, startedAt: getTime()})
      this.tintPreviewKey(control.visual, PREVIEW_KEY_FLASH)
      action()
    }, primary, 30, PREVIEW_KEY_HEIGHT)
    const visual = control.visual
    // The Preview cursor can remain over a key after release. Keep its resting style identical in every input state.
    visual.hoveredBaseType = "Color"
    visual.defaultBorderType = "Color"
    visual.hoveredBorderType = "Color"
    visual.borderDefaultColor = PALETTE.rim
    visual.borderHoveredColor = PALETTE.rim
    visual.borderTriggeredColor = PALETTE.rim
    visual.hoveredBorderSize = visual.defaultBorderSize
    visual.triggeredBorderSize = visual.defaultBorderSize
    this.tintPreviewKey(visual, restingColor)
    return control
  }

  private tintPreviewKey(visual: RoundedRectangleVisual, color: vec4): void {
    visual.baseDefaultColor = color
    visual.baseHoveredColor = color
    visual.baseTriggeredColor = color
  }

  private fadePreviewKeys(): void {
    const now = getTime()
    for (const [visual, {restingColor, startedAt}] of this.previewKeyFlashes) {
      const remaining = Math.max(0, 1 - (now - startedAt) / PREVIEW_KEY_FADE_SECONDS)
      this.tintPreviewKey(visual, vec4.lerp(restingColor, PREVIEW_KEY_FLASH, remaining * remaining))
      if (remaining === 0) this.previewKeyFlashes.delete(visual)
    }
  }

  private showPreviewKeyboard(open: boolean): void {
    if (!this.previewKeyboard) return
    this.previewKeyboard.host.enabled = open
    for (const control of this.editorControls) control.enabled = !open
    this.titleField.placeholderText = open ? FOCUSED_EMPTY_TITLE : TASK_TITLE_PLACEHOLDER
    if (open) this.resetPreviewCaret()
    else if (this.previewCaret) this.previewCaret.getSceneObject().enabled = false
    if (!open) this.setPreviewKeyboardShift(false)
    this.editor.layout.refreshChildren()
  }

  private resetPreviewCaret(): void {
    this.previewCaretNeedsLayout = true
    // Clear removes its button and widens the text viewport in UIKit's batched layout pass.
    this.previewCaretLayoutDelay = 2
    this.previewCaretBlinkStart = getTime()
  }

  private updatePreviewCaret(): void {
    const caret = this.previewCaret
    if (!caret || !this.editorOpen || !this.previewKeyboard?.host.enabled) return
    const host = caret.getSceneObject()
    if (this.previewCaretNeedsLayout) {
      if (this.previewCaretLayoutDelay > 0) {
        this.previewCaretLayoutDelay--
        host.enabled = false
        return
      }
      const title = this.titleField.text
      const text = this.titleField.textComponent
      if (text.text !== (title || FOCUSED_EMPTY_TITLE)) return
      let positions: CursorPosition[]
      let height: number
      try {
        positions = text.getCursorPositions()
        height = text.getCursorHeight()
      } catch {
        // UIKit may have already queried glyph geometry this frame.
        return
      }
      const cursor = positions.find(({index}) => index === title.length) ?? positions[positions.length - 1]
      if (!cursor || height <= 0) return
      const offsets = text.getSceneObject().getComponent("ScreenTransform").offsets
      // Cursor coordinates include the text box offsets. Remove them for a child of the text object.
      const x = cursor.position.x - (offsets.left + offsets.right) / 2 + 0.05
      const y = cursor.position.y - (offsets.top + offsets.bottom) / 2 + height * 0.25
      caret.size = new vec2(0.08, height)
      host.getTransform().setLocalPosition(new vec3(x, y, 0.008))
      this.previewCaretNeedsLayout = false
    }
    const blinkPhase = Math.floor((getTime() - this.previewCaretBlinkStart) / PREVIEW_CARET_BLINK_SECONDS)
    host.enabled = blinkPhase % 2 === 0
  }

  private setPreviewKeyboardShift(shifted: boolean): void {
    if (this.previewKeyboardShift === shifted) return
    this.previewKeyboardShift = shifted
    for (const {letter, control} of this.previewLetterKeys) {
      this.updateText(control.label, shifted ? letter.toUpperCase() : letter)
    }
  }

  private onPreviewTitleKey(event: KeyPressEvent): void {
    // The interactive Preview can deliver hardware key events without a native text session.
    if (!this.editorOpen || event.modifiers.some((key) => key !== KeyModifiers.Shift)) return
    const character = previewTitleCharacter(event.key, event.modifiers.includes(KeyModifiers.Shift))
    if (character === null && event.key !== Keys.Backspace) return
    this.applyPreviewTitleKey(character)
  }

  private applyPreviewTitleKey(character: string | null): void {
    const current = this.titleField.text
    const title = character === null ? Array.from(current).slice(0, -1).join("") : current + character
    this.updateTitleFromInput(title)
  }

  private updateTitleFromInput(value: string): void {
    if (!this.editorOpen) return
    const title = value.slice(0, MAX_TASK_TITLE_LENGTH)
    if (this.titleField.text !== title) this.titleField.text = title
    if (title === this.lastTitle) return
    this.lastTitle = title
    if (this.previewKeyboard?.host.enabled) this.resetPreviewCaret()
    this.emit("title", title)
  }

  private renderReminders(): void {
    const tasks = this.reminderView.tasks
    if (!tasks.some((task) => task.id === this.selectedId)) this.selectedId = tasks.length ? tasks[0].id : null
    const position = tasks.findIndex((task) => task.id === this.selectedId)
    const pageStart = Math.max(0, Math.floor(position / ROWS_PER_PAGE) * ROWS_PER_PAGE)
    const selected = tasks[position]
    this.breakPrompt.host.enabled = this.reminderView.breakVisible
    this.priorityGroup.host.enabled = tasks.length !== 0
    this.updateText(this.priorityHeading, "Due now" + (tasks.length > 1 ? " · " + tasks.length : ""))
    for (let index = 0; index < this.reminderSelectors.length; index++) {
      const row = tasks[pageStart + index]
      const choice = this.reminderSelectors[index]
      choice.host.enabled = Boolean(row)
      choice.visual.baseDefaultColor = row?.id === this.selectedId ? PALETTE.selected :
        row?.priority === "High" ? PALETTE.breakPanel : PALETTE.quiet
      this.updateText(choice.label, row ? row.title : "")
    }
    this.updateText(this.reminderTitle, selected?.title ?? "")
    this.updateText(this.reminderDetail, selected?.detail ?? "")
    for (const entry of this.reminderActions) {
      entry.control.host.enabled = entry.action === "Next"
        ? tasks.length > ROWS_PER_PAGE
        : Boolean(selected && selected.actions.indexOf(entry.action) !== -1)
      if (entry.action === "Acknowledge") {
        this.updateText(entry.control.label, selected?.detail === "ETA reached" ? "Restart timer" : "Start task")
      }
    }
    this.refresh(this.priorityGroup.host, "Priority Header")
    this.refresh(this.priorityGroup.host, "Priority Order")
    this.refresh(this.priorityGroup.host, "Reminder Actions")
    this.reminderStack.layout.refreshChildren()
  }

  private renderList(): void {
    const active = this.listView.active
    this.activeGroup.host.enabled = Boolean(active) && this.selectedTab === "due"
    this.updateText(this.activeLabel, active ? active.title + "  ·  " + active.detail : "")
    if (active) this.renderTaskStatus(this.activeStatus, active)
    this.activeGroup.layout.refreshChildren()

    const tasks = this.listView[this.selectedTab]
    const lastPage = Math.max(0, Math.ceil(tasks.length / ROWS_PER_PAGE) - 1)
    this.backlogPage = Math.min(this.backlogPage, lastPage)
    this.updateText(this.dueTab.label, "Due  ·  " + (this.listView.due.length + (active ? 1 : 0)))
    this.updateText(this.upcomingTab.label, "Upcoming  ·  " + this.listView.upcoming.length)
    this.dueTab.visual.baseDefaultColor = this.selectedTab === "due" ? PALETTE.selected : PALETTE.quiet
    this.upcomingTab.visual.baseDefaultColor = this.selectedTab === "upcoming" ? PALETTE.selected : PALETTE.quiet
    this.backlogTitle.getSceneObject().enabled = tasks.length === 0
    this.updateText(this.backlogTitle, this.selectedTab === "due" ? "Nothing due" : "Nothing scheduled")
    for (let index = 0; index < ROWS_PER_PAGE; index++) {
      const task = tasks[this.backlogPage * ROWS_PER_PAGE + index]
      const row = this.backlogRows[index]
      row.surface.host.enabled = Boolean(task)
      this.updateText(row.title, task?.title ?? "")
      this.updateText(row.detail, task?.detail ?? "")
      if (task) this.renderTaskStatus(row.status, task)
      const canComplete = task?.actions.includes("Done") ?? false
      if (row.done.host.enabled !== canComplete) {
        row.done.host.enabled = canComplete
        row.surface.layout.refreshChildren()
      }
    }
    this.backlogPrevious.host.enabled = this.backlogPage > 0
    this.backlogNext.host.enabled = this.backlogPage < lastPage
    this.backlogPages.host.enabled = lastPage > 0
    this.backlogPages.layout.refreshChildren()
    this.updateText(this.backlogPageLabel, lastPage ? (this.backlogPage + 1) + " / " + (lastPage + 1) : "")
    this.backlog.layout.refreshChildren()
    this.taskList.layout.refreshChildren()
    const rowCount = Math.min(ROWS_PER_PAGE, tasks.length - this.backlogPage * ROWS_PER_PAGE)
    const taskHeight = rowCount ? rowCount * (TASK_ROW_HEIGHT + BACKLOG_GAP) : EMPTY_ROW_HEIGHT + BACKLOG_GAP
    const pageHeight = lastPage ? PAGE_HEIGHT + BACKLOG_GAP : 0
    const activeHeight = this.activeGroup.host.enabled ? BUTTON_HEIGHT + LIST_GAP : 0
    const visibleHeight = LIST_TOP_PADDING + BUTTON_HEIGHT + LIST_GAP + activeHeight + TAB_HEIGHT + taskHeight + pageHeight + 0.3
    if (this.taskListBacking.height !== visibleHeight) {
      this.sizeGlass(this.taskListBacking, visibleHeight, (this.taskList.layout.height - visibleHeight) / 2)
    }
  }

  private selectTaskListTab(tab: TaskListTab): void {
    if (this.selectedTab === tab) return
    this.selectedTab = tab
    this.backlogPage = 0
    this.renderList()
  }

  private renderVisibility(): void {
    const noPanel = !this.editorOpen && !this.listView.open
    this.editor.host.enabled = this.editorOpen
    this.taskList.host.enabled = this.listView.open && !this.editorOpen
    this.navigation.host.enabled = !this.phoneInUse && noPanel
    this.reminderStack.host.enabled = noPanel && this.reminderView.breakVisible
  }

  private selectReminder(index: number): void {
    const position = this.reminderView.tasks.findIndex((task) => task.id === this.selectedId)
    const pageStart = Math.max(0, Math.floor(position / ROWS_PER_PAGE) * ROWS_PER_PAGE)
    const task = this.reminderView.tasks[pageStart + index]
    if (task) this.selectedId = task.id
    this.renderReminders()
  }

  private nextReminder(): void {
    const tasks = this.reminderView.tasks
    const position = tasks.findIndex((task) => task.id === this.selectedId)
    const nextPage = (Math.floor(position / ROWS_PER_PAGE) + 1) * ROWS_PER_PAGE
    this.selectedId = tasks[nextPage < tasks.length ? nextPage : 0].id
    this.renderReminders()
  }

  private changeBacklogPage(delta: number): void {
    this.backlogPage = Math.max(0, this.backlogPage + delta)
    this.renderList()
  }

  private emit(type: string, value?: string | number, id?: number): void {
    this.onIntent?.({type, value, id})
  }

  private panel(host: SceneObject, height: number, gap = 0.18): Surface {
    new CanvasController(host).ensure(new vec2(PANEL_WIDTH, height))
    return this.layout(host, PANEL_WIDTH, height, FlexDirection.Column, gap, FlexJustify.Center)
  }

  private row(parent: Surface, name: string, width: number, authored = false, height = BUTTON_HEIGHT): Surface {
    const host = authored ? this.child(parent.host, name) : this.add(parent.host, name)
    const row = this.layout(host, width, height, FlexDirection.Row, 0.35, FlexJustify.Center)
    this.cell(parent, host, width, height)
    return row
  }

  private layout(
    host: SceneObject, width: number, height: number, direction: FlexDirection, gap: number, justify: FlexJustify
  ): Surface {
    const layout = host.createComponent(FlexLayout.getTypeName()) as FlexLayout
    layout.autoDiscoverItemsOnStart = false
    layout.direction = direction
    layout.width = width
    layout.height = height
    layout.rowGap = gap
    layout.columnGap = gap
    layout.justifyContent = justify
    layout.alignItems = FlexAlign.Center
    return {host, layout}
  }

  private cell(parent: Surface, host: SceneObject, width: number, height: number): void {
    const item = host.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = width
    item.overrideHeight = height
    item.flexShrink = 0
    parent.layout.addItems([item])
  }

  private button(
    parent: Surface, host: SceneObject, text: string, width: number, action: () => void, primary = false,
    textSize = 36, height = BUTTON_HEIGHT, colliderSize = new vec3(width, height, 3)
  ): Control {
    const button = host.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: primary ? "Primary" : "Secondary"})
    button.cornerRadius = Math.min(height / 2, 1.1)
    button.size = new vec3(width, height, 1)
    const fitCollider = () => {
      button.colliderFitElement = false
      // Give direct pinches room to land on either side of the button face.
      button.colliderSize = colliderSize
      button.colliderCenter = vec3.zero()
    }
    fitCollider()
    button.onInitialized.add(fitCollider)
    button.initialize()

    const visual = button.visual as RoundedRectangleVisual
    visual.transparencyEnabled = true
    visual.defaultBaseType = "Color"
    visual.hoveredBaseType = "Gradient"
    visual.hoveredGradient = {
      enabled: true, type: "Linear", start: new vec2(0, 1), end: new vec2(0, -1),
      stop0: {enabled: true, percent: 0, color: PALETTE.hoverGlint},
      stop1: {enabled: true, percent: 1, color: PALETTE.hover},
    }
    visual.triggeredBaseType = "Color"
    visual.baseDefaultColor = primary ? PALETTE.primary : PALETTE.quiet
    visual.baseTriggeredColor = PALETTE.press
    visual.defaultHasBorder = true
    visual.hoveredHasBorder = true
    visual.triggeredHasBorder = true
    visual.defaultBorderType = "Gradient"
    visual.borderDefaultGradient = glassRim(primary ? PALETTE.panelEdge : PALETTE.rim)
    visual.hoveredBorderType = "Gradient"
    visual.borderHoveredGradient = glassRim(PALETTE.panelEdge)
    visual.triggeredBorderType = "Color"
    visual.defaultBorderSize = 0.055
    visual.hoveredBorderSize = 0.085
    visual.triggeredBorderSize = 0.075
    visual.borderTriggeredColor = PALETTE.accent

    const label = addContentToElement(host, {text, textSize, textSizing: TextSizing.Fit, autoResize: false})
    label.padding = {left: 0.24, right: 0.24, top: 0.08, bottom: 0.08}
    this.styleText(label, PALETTE.text, primary ? 600 : 500)
    this.cell(parent, host, width, height)
    button.onTriggerUp.add(action)
    return {host, label, visual}
  }

  private label(
    parent: Surface, name: string, text: string, width: number, height: number, role: TextRole = "body", authored = false
  ): ElementContent {
    const host = authored ? this.child(parent.host, name) : this.add(parent.host, name)
    const styles = {
      body: {size: 37, color: PALETTE.text, weight: 500},
      title: {size: 53, color: PALETTE.text, weight: 700},
      muted: {size: 34, color: PALETTE.muted, weight: 400},
      accent: {size: 38, color: PALETTE.accent, weight: 600},
      status: {size: 34, color: PALETTE.text, weight: 600},
    }
    const style = styles[role]
    const label = addContentToElement(host, {
      text,
      textAlignment: TextAlignment.Left,
      textSize: style.size,
      textSizing: TextSizing.Fit,
      sizeOverride: new vec2(width, height)
    })
    this.styleText(label, style.color, style.weight)
    this.cell(parent, host, width, height)
    return label
  }

  private plate(
    host: SceneObject, width: number, height: number, color: vec4,
    edge: vec4, cornerRadius: number, depth: number
  ): void {
    const object = this.backingObject(host, depth)
    const plate = object.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    plate.size = new vec2(width, height)
    plate.cornerRadius = cornerRadius
    plate.blendMode = RoundedRectBlendMode.Normal
    plate.border = true
    plate.borderType = "Color"
    plate.borderSize = 0.04
    plate.borderColor = edge
    plate.backgroundColor = color
  }

  private glassPlate(parent: SceneObject, height: number, corner = 1.8, warmth = 0): GlassBacking {
    const host = this.backingObject(parent, -0.65)
    const material = this.glassMaterial.clone()
    const visual = host.createComponent("Component.RenderMeshVisual")
    visual.mesh = this.glassMesh
    visual.mainMaterial = material
    const backing = {host, material, height, corner, warmth}
    this.sizeGlass(backing, height, 0)
    return backing
  }

  private sizeGlass(backing: GlassBacking, height: number, y: number): void {
    backing.height = height
    const transform = backing.host.getTransform()
    transform.setLocalPosition(new vec3(0, y, -0.65))
    transform.setLocalScale(new vec3(PANEL_WIDTH, height, 1))
    backing.material.mainPass.panelGeometry = new vec4(PANEL_WIDTH, height, backing.corner, backing.warmth)
  }

  private backingObject(host: SceneObject, depth: number): SceneObject {
    const content = host.children
    const object = this.add(host, "Card Backing")
    // Hierarchy sorting draws the backing before the authored content.
    for (const child of content) {
      child.removeParent()
      child.setParent(host)
    }
    object.getTransform().setLocalPosition(new vec3(0, 0, depth))
    return object
  }

  private styleText(label: ElementContent, color: vec4, weight: number): void {
    label.useTextColorOverride = true
    label.textColorOverride = color
    this.labelWeights.set(label, weight)
    label.onInitialized.add(() => this.applyFont(label))
  }

  private applyFont(label: ElementContent): void {
    const native = label.textComponent
    if (!native) return
    if (this.font) native.font = this.font
    native.weight = this.labelWeights.get(label) ?? 500
  }

  private updateText(label: ElementContent, text: string): void {
    if (label.text === text) return
    label.text = text
    this.applyFont(label)
  }

  private refresh(host: SceneObject, name: string): void {
    const layout = this.child(host, name).getComponent(FlexLayout.getTypeName()) as FlexLayout
    layout.refreshChildren()
  }

  private child(parent: SceneObject, name: string): SceneObject {
    for (let index = 0; index < parent.getChildrenCount(); index++) {
      const child = parent.getChild(index)
      if (child.name === name) return child
    }
    throw new Error("Focus reminders is missing " + parent.name + "/" + name)
  }

  private add(parent: SceneObject, name: string): SceneObject {
    return createChildSceneObjectWithParentLayer(name, parent)
  }
}

function createGlassMesh(): RenderMesh {
  const builder = new MeshBuilder([{name: "position", components: 3}, {name: "texture0", components: 2}])
  builder.topology = MeshTopology.Triangles
  builder.indexType = MeshIndexType.UInt16
  builder.appendVerticesInterleaved([
    -0.5, -0.5, 0, 0, 0,
    0.5, -0.5, 0, 1, 0,
    0.5, 0.5, 0, 1, 1,
    -0.5, 0.5, 0, 0, 1,
  ])
  builder.appendIndices([0, 1, 2, 0, 2, 3])
  builder.updateMesh()
  return builder.getMesh()
}

function glassRim(edge: vec4): GradientParameters {
  return {
    enabled: true, type: "Linear", start: new vec2(-0.65, 1), end: new vec2(0.65, -1),
    stop0: {enabled: true, percent: 0, color: edge},
    stop1: {enabled: true, percent: 0.52, color: new vec4(edge.x, edge.y, edge.z, edge.w * 0.27)},
    stop2: {enabled: true, percent: 1, color: new vec4(edge.x, edge.y, edge.z, edge.w * 0.68)},
  }
}

function previewTitleCharacter(key: Keys, shifted: boolean): string | null {
  if (key === Keys.Space) return " "
  if (key >= Keys.Zero && key <= Keys.Nine && !shifted) return String(key - Keys.Zero)
  if (key < Keys.A || key > Keys.Z) return null
  const alphabet = shifted ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ" : "abcdefghijklmnopqrstuvwxyz"
  return alphabet.charAt(key - Keys.A)
}
