import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {canPinch, expectLabel, expectLabelIncludes, FocusPreviewInteractor, label, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusTaskActionsEta extends Scenario {
  async run(): Promise<void> {
    const preview = new FocusPreviewInteractor()
    // Allow the form's selected clock minute to remain current through Save.
    const secondsLeft = 60 - new Date().getSeconds()
    if (secondsLeft < 8) await sleep(secondsLeft * 1000)
    await preview.addDueTask("Tablet reminder", {daily: true})
    await preview.addDueTask("Review notes", {high: true})
    await preview.addDueTask("Pack bag")
    await preview.pinch("Use Phone")
    await preview.scrollPhone(10700)
    await waitFor("first reminder", () => canPinch("Reminder Acknowledge"), 2000)

    const select = async (title: string) => {
      const choices = ["Priority Task 1", "Priority Task 2", "Priority Task 3"]
      const name = choices.find((choice) => label(choice) === title)
      if (!name) throw new Error("Missing reminder for " + title)
      await preview.pinch(name)
    }

    await select("Review notes")
    expect(canPinch("Reminder Done"), "Regular nudge offers Done").toBe(true)
    expect(canPinch("Reminder Deny"), "Regular nudge has one completion action").toBe(false)
    await preview.pinch("Reminder Acknowledge")
    expectLabel("Priority Task 2", "Pack bag")
    await preview.pinch("Tasks")
    expectLabelIncludes("Active Task Details", "Review notes")
    expectLabelIncludes("Active Task Details", "Time left 00:")
    await preview.pinch("Active Done")
    expect(visible("Active Task"), "Active task after early Done").toBe(false)
    await preview.pinch("Close Tasks")

    await select("Pack bag")
    await preview.pinch("Reminder Acknowledge")
    expectLabel("Priority Task 1", "Tablet reminder")
    await waitFor("Pack bag's ETA expiry", () => label("Priority Task 2") === "Pack bag", 11000)
    await select("Pack bag")
    expectLabelIncludes("Reminder Details", "ETA reached")
    await preview.pinch("Reminder Snooze")
    const snoozedAt = getTime()
    expectLabel("Priority Task 1", "Tablet reminder")
    await sleep(3300)
    expectLabel("Priority Task 1", "Tablet reminder")
    await waitFor("Pack bag to resurface after snooze", () => label("Priority Task 2") === "Pack bag", 2800)
    expect(getTime() - snoozedAt, "Five-second snooze").toBeGreaterThan(4.2)
    await select("Pack bag")
    await preview.pinch("Reminder Acknowledge")
    await preview.pinch("Tasks")
    expectLabelIncludes("Active Task Details", "Pack bag")
    const remaining = Number(label("Active Task Details").match(/Time left 00:(\d{2})/)?.[1] ?? 0)
    expect(remaining, "Restarted ten-second ETA").toBeGreaterThan(8)
    expect(canPinch("Active Cancel"), "Active task has one completion action").toBe(false)
    await preview.pinch("Active Done")
    expect(visible("Active Task"), "Active task after Done").toBe(false)
    await preview.pinch("Close Tasks")

    expectLabel("Priority Task 1", "Tablet reminder")
    expect(canPinch("Reminder Done"), "Tablet can be completed").toBe(true)
    expect(canPinch("Reminder Snooze"), "Tablet can be snoozed").toBe(true)
    expect(canPinch("Reminder Deny"), "Required reminder has no Deny").toBe(false)
    expect(canPinch("Reminder Cancel"), "Required reminder has no Cancel").toBe(false)
    await preview.pinch("Reminder Snooze")
    expect(visible("Priority Reminders"), "Snoozed occurrence is hidden from due group").toBe(false)
    await preview.pinch("Tasks")
    expectLabelIncludes("Backlog Task 1", "Tablet reminder")
    expectLabelIncludes("Backlog Detail 1", "Snoozed")
    await preview.pinch("Close Tasks")
    await waitFor("same tablet occurrence to resurface", () => label("Priority Task 1") === "Tablet reminder", 6500)
    await preview.pinch("Reminder Acknowledge")
    await preview.pinch("Tasks")
    expectLabelIncludes("Active Task Details", "Tablet reminder")
    expect(canPinch("Active Done")).toBe(true)
    expect(canPinch("Active Cancel"), "Active required task has no Cancel").toBe(false)
    await preview.pinch("Active Done")
    expect(visible("Active Task")).toBe(false)
    expectLabel("Backlog Heading", "Nothing due")
    expect(visible("Pending Tasks Badge"), "Tomorrow's reminder does not count as due today").toBe(false)
    await preview.pinch("Upcoming Tasks Tab")
    expectLabel("Backlog Task 1", "Tablet reminder")
    expect(canPinch("Backlog Done 1"), "The next occurrence cannot be completed by a second click").toBe(false)
    expect(/^\d{1,2}\/\d{1,2} \d{2}:\d{2}/.test(label("Backlog Detail 1")), "Next daily occurrence shows its date").toBe(true)
    await preview.pinch("Close Tasks")
    expect(visible("Priority Reminders"), "Completed daily occurrence is no longer due").toBe(false)
  }
}
