import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {canPinch, expectLabel, FocusPreviewInteractor, label, objectNamed, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusTaskCreation extends Scenario {
  async run(): Promise<void> {
    const preview = new FocusPreviewInteractor()
    await waitFor("Tasks button", () => canPinch("Tasks"), 2000)
    expect(visible("Task List"), "Task list is initially closed").toBe(false)
    expect(visible("Pending Tasks Badge"), "A fresh Preview starts without due tasks").toBe(false)
    await preview.pinch("Tasks")
    expectLabel("Backlog Heading", "Nothing due")
    await preview.pinch("Upcoming Tasks Tab")
    expectLabel("Backlog Heading", "Nothing scheduled")
    await preview.pinch("Close Tasks")
    await preview.pinch("New Task")
    expect(visible("Task Editor")).toBe(true)
    const title = "Go 2"
    if (global.deviceInfoSystem.isEditor()) {
      expect(visible("Preview Keyboard")).toBe(false)
      await preview.pinch("Task Title")
      expect(visible("Preview Keyboard")).toBe(true)
      const caret = objectNamed("Preview Title Caret")
      const caretX = () => caret.getTransform().getLocalPosition().x
      await waitFor("caret to appear in the empty title", () => caret.isEnabledInHierarchy, 1800)
      const emptyCaretX = caretX()
      await waitFor("caret to blink off", () => !caret.isEnabledInHierarchy, 1800)
      await preview.pinch("Preview Key Shift")
      const letterKey = objectNamed("Preview Key g").getComponent(Button.getTypeName()) as Button
      const restingOpacity = letterKey.visual.baseDefaultColor.w
      let pressedOpacity = restingOpacity
      letterKey.onTriggerUp.add(() => { pressedOpacity = letterKey.visual.baseDefaultColor.w })
      await preview.pinch("Preview Key g")
      await waitFor("caret to follow the typed character", () => caretX() > emptyCaretX, 1000)
      expect(pressedOpacity, "Key flashes on release").toBeGreaterThan(restingOpacity)
      await waitFor("key highlight to fade", () => letterKey.visual.baseDefaultColor.w === restingOpacity, 1000)
      expect(letterKey.visual.baseHoveredColor.w, "Hover does not retain the highlight").toBe(restingOpacity)
      await preview.pinch("ClearButton")
      await waitFor("Clear returns the caret to the start", () =>
        caret.isEnabledInHierarchy && Math.abs(caretX() - emptyCaretX) < 0.05, 1000)
      for (const key of ["Shift", "g", "o", "Space", "1", "Delete", "2", "Done"]) {
        await preview.pinch("Preview Key " + key)
      }
      expect(visible("Preview Keyboard")).toBe(false)
      expect(caret.isEnabledInHierarchy, "Done hides the caret").toBe(false)
    } else {
      await preview.enterTaskTitle(title)
    }
    expectLabel("Deadline", "Deadline In 30 min")
    expect(statusColor("Deadline"), "A deadline within 30 minutes uses amber").toBe("amber")
    await preview.pinch("Deadline")
    expectLabel("Deadline", "Deadline In 1 hr")
    expect(statusColor("Deadline"), "A later deadline uses green").toBe("green")
    await preview.pinch("Priority")
    expectLabel("Priority", "Priority High")
    expect(statusColor("Priority"), "High priority uses red").toBe("red")
    await preview.pinch("Estimate")
    expectLabel("Estimate", "Estimate 15 sec")
    await preview.pinch("Save Task")
    expect(visible("Task Editor")).toBe(false)
    expect(visible("Task List"), "Saving from the plus icon returns to the room").toBe(false)
    await preview.pinch("Tasks")
    expect(visible("Task List")).toBe(true)

    const backlogNames = ["Backlog Task 1", "Backlog Task 2", "Backlog Task 3"]
    expect(backlogNames.map(label).includes(title), "Future task stays out of Due").toBe(false)
    await preview.pinch("Upcoming Tasks Tab")
    const savedIndex = backlogNames.map(label).indexOf(title)
    expect(savedIndex, "Saved task appears in Upcoming").toBeGreaterThan(-1)
    const detail = label("Backlog Detail " + (savedIndex + 1))
    expect(/^15 sec · Deadline \d\d:\d\d$/.test(detail), `Saved task details: ${detail}`).toBe(true)
    const savedPriority = "Backlog " + (savedIndex + 1) + " Priority"
    const savedDeadline = "Backlog " + (savedIndex + 1) + " Deadline Status"
    expectLabel(savedPriority, "High")
    expectLabel(savedDeadline, "Later")
    expect(statusColor(savedPriority), "List priority stays red independently of the deadline").toBe("red")
    expect(statusColor(savedDeadline), "List deadline stays green independently of the priority").toBe("green")

    await preview.pinch("Close Tasks")
    expect(visible("Reminder Stack"), "Idle users see no floating task nudge").toBe(false)
    await preview.addDueTask("Review notes")

    await preview.pinch("Tasks")
    await preview.pinch("Upcoming Tasks Tab")
    const doneIndex = backlogNames.map(label).indexOf(title)
    expect(doneIndex, "Future task is selectable for completion").toBeGreaterThan(-1)
    await preview.pinch("Backlog Done " + (doneIndex + 1))
    expect(visible("Task List"), "Completing a task keeps Tasks open").toBe(true)
    expect(backlogNames.map(label).includes(title), "Completed future task leaves Upcoming").toBe(false)
    await preview.pinch("Due Tasks Tab")
    expect(backlogNames.map(label).includes("Review notes"), "Completing one row leaves other tasks available").toBe(true)
    expectLabel("Backlog 1 Deadline Status", "Due now")
    expect(statusColor("Backlog 1 Deadline Status")).toBe("red")
    expect(statusColor("Backlog 1 Priority")).toBe("amber")
  }
}

function statusColor(name: string): string {
  const content = objectNamed(name).getComponent(ElementContent.getTypeName()) as ElementContent
  const color = content.textColorOverride
  if (color.y > color.x && color.y > color.z) return "green"
  if (color.x > color.y && color.y - color.z > 0.2) return "amber"
  return color.x - color.y > 0.2 && color.x - color.z > 0.2 ? "red" : "unrecognized"
}
