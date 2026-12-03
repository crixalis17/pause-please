import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {FocusRemindersState, SAMPLE_APP} from "../FocusRemindersState"
import {expectLabel, FocusPreviewInteractor, label, objectNamed, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusIdleSitting extends Scenario {
  async run(): Promise<void> {
    const state = new FocusRemindersState()
    state.updateSitting(true, 0)
    state.updateSitting(false, 14)
    state.updateSitting(true, 20)
    state.updateSitting(true, 34.9)
    expect(state.isBreakVisible(), "Standing early resets the full sitting timer").toBe(false)
    for (let tick = 0; tick <= 20; tick++) state.recordScroll(SAMPLE_APP, 25 + tick / 2)
    state.updateSitting(true, 35)
    expect(state.isScrollBreakVisible(), "A simultaneous break keeps priority tasks eligible").toBe(true)
    state.dismissBreak()
    state.updateSitting(true, 90)
    expect(state.isBreakVisible(), "Dismissing both triggers clears the shared prompt for this sitting session").toBe(false)
    state.updateSitting(false, 91)
    state.updateSitting(true, 100)
    state.updateSitting(true, 115)
    state.putPhoneAway()
    expect(state.isBreakVisible(), "Putting away the phone preserves a sitting prompt").toBe(true)
    state.updateSitting(false, 116)
    expect(state.isBreakVisible(), "Standing clears the sitting prompt").toBe(false)

    const preview = new FocusPreviewInteractor()
    await waitFor("room navigation", () => label("Room Move") === "Walk to bed", 2000)
    await preview.pinch("Room Move")
    await waitFor("bedside", () => label("Room Move") === "Sit on bed", 3600)
    await preview.pinch("Room Move")
    await waitFor("seated animation to finish", () => label("Room Move") === "Stand up", 1800)
    const seatedAt = getTime()
    await sleep(6500)
    expect(visible("Break Prompt"), "Brief sitting stays below the threshold").toBe(false)

    await preview.pinch("Tasks")
    await sleep(8700)
    expect(visible("Task List"), "The task list stays open when the sitting threshold passes").toBe(true)
    expect(visible("Break Prompt"), "The sitting prompt waits for the task list to close").toBe(false)
    await preview.pinch("Close Tasks")
    await waitFor("the bedside sitting prompt", () => visible("Break Prompt"), 1800)
    expect(getTime() - seatedAt, "The demo gives the wearer time to sit").toBeGreaterThan(14.7)
    expectLabel("Break Message", "Stretch or take a short walk.")
    expect(visible("Virtual Phone"), "Sitting can trigger a break with the phone put away").toBe(false)
    expect(visible("Priority Reminders"), "A sitting-only break leaves tasks behind the bell").toBe(false)
    expect(objectNamed("Reminder Stack").getParent()?.name, "The sitting card is anchored in the bedroom").toBe("Bedroom")

    await preview.pinch("Use Phone")
    expect(visible("Break Prompt"), "Taking out the phone keeps the existing break").toBe(true)
    expect(objectNamed("Reminder Stack").getParent()?.name, "The card moves above the phone").toBe("Focus Reminders UI")
    await preview.pinch("Dismiss Break")
    await sleep(600)
    expect(visible("Break Prompt"), "Dismissing leaves the break hidden in the same session").toBe(false)
  }
}
