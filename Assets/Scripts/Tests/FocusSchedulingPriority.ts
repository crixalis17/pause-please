import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {FocusRemindersState} from "../FocusRemindersState"
import {expectLabel, FocusPreviewInteractor, label, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusSchedulingPriority extends Scenario {
  async run(): Promise<void> {
    const state = new FocusRemindersState()
    const deadline = 1000
    state.addTask({title: "Stretch notes", deadline, priority: "Normal", estimateSeconds: 10})
    state.addTask({title: "Plan tomorrow", deadline, priority: "High", estimateSeconds: 10})
    state.addTask({title: "Sort desk", deadline, priority: "High", estimateSeconds: 15})
    expect(state.readDueTasks(deadline - 16)).toEqual([])
    expect(state.readDueTasks(deadline - 15).map((task) => task.title)).toEqual(["Sort desk"])
    expect(state.readDueTasks(deadline).map((task) => task.title), "Tied deadlines sort by priority, then estimate")
      .toEqual(["Sort desk", "Plan tomorrow", "Stretch notes"])

    const preview = new FocusPreviewInteractor()
    await preview.pinch("New Task")
    await preview.enterTaskTitle("Stretch notes")
    expectLabel("Deadline", "Deadline In 30 min")
    await preview.pinch("Priority")
    expectLabel("Priority", "Priority High")
    await preview.pinch("Save Task")

    await preview.addDueTask("Review notes", {high: true})
    await preview.addDueTask("Pack bag")
    expect(visible("Reminder Stack"), "Saving a scheduled task does not pop up a card").toBe(false)
    await preview.pinch("Use Phone")
    expect(visible("Reminder Stack"), "The phone starts with no reminder cards").toBe(false)
    await preview.scrollPhone(10700)
    await waitFor("break during scrolling", () => visible("Break Prompt"), 2500)
    expect(visible("Priority Reminders")).toBe(true)
    expect(visible("Task List"), "The full task list stays behind the bell").toBe(false)
    const priorities = ["Priority Task 1", "Priority Task 2", "Priority Task 3"]
    expect(priorities.map(label), "Only due tasks appear alongside the break")
      .toEqual(["Review notes", "Pack bag", ""])
  }
}
