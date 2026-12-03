import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {FocusPhoneScreen} from "../FocusPhoneScreen"
import {FocusRemindersState, SAMPLE_APP} from "../FocusRemindersState"
import {FocusPreviewInteractor, label, objectNamed, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusScrollingDetection extends Scenario {
  async run(): Promise<void> {
    const preview = new FocusPreviewInteractor()
    await waitFor("room controls", () => visible("Room Controls"), 2000)
    const screen = objectNamed("Focus Reminders UI").getComponent(FocusPhoneScreen.getTypeName()) as FocusPhoneScreen

    await preview.addDueTask("Review notes")
    await preview.pinch("Use Phone")
    await waitFor("first reel picture and sound", () => screen.playback().playing && screen.playback().soundPlaying, 4000)
    const firstReel = screen.playback().clip
    const firstSound = screen.playback().sound
    expect(firstReel, "The first supplied video is first in the feed").toBe("Reel 01")
    expect(firstSound, "The first video uses its matching audio track").toBe("Reel 01")
    await preview.pinch("Screen")
    expect(screen.readPosition(), "Opening or clicking the screen without dragging leaves the feed still").toBe(0)
    expect(Boolean(findSceneObjectByName("Scroll Time")), "The scroll timer is hidden from the demo").toBe(false)
    expect(visible("Reminder Stack"), "Opening the phone does not show due tasks").toBe(false)

    await preview.scrollPhone(5600)
    expect(screen.readPosition(), "Dragging the screen snaps one clip forward").toBe(1)
    await waitFor("next reel picture and sound", () => {
      const playback = screen.playback()
      return playback.playing && playback.soundPlaying && playback.clip !== firstReel && playback.sound !== firstSound
    }, 4000)
    const secondReel = screen.playback().clip
    const secondSound = screen.playback().sound
    expect(secondReel).toBe("Reel 02")
    expect(secondSound).toBe("Reel 02")
    expect(visible("Break Prompt"), "One short burst stays below the threshold").toBe(false)
    expect(visible("Priority Reminders"), "Tasks stay hidden until the threshold").toBe(false)
    const pausedPosition = screen.readPosition()
    await sleep(1000)
    expect(screen.readPosition(), "Feed stays on the selected reel after release").toBe(pausedPosition)

    await preview.scrollPhone(5400)
    expect(label("Break Message"), "The combined bursts trigger the break").toBe("Stretch or take a short walk.")
    expect(visible("Priority Reminders"), "Due tasks appear with the break").toBe(true)
    await waitFor("the break pauses picture and sound", () => !screen.playback().playing && !screen.playback().soundPlaying, 2000)
    await preview.pinch("Dismiss Break")
    expect(visible("Break Prompt")).toBe(false)
    expect(visible("Priority Reminders"), "Dismissing the break also hides due tasks").toBe(false)
    await waitFor("third reel resumes after the break", () => {
      const playback = screen.playback()
      return playback.playing && playback.soundPlaying && playback.clip !== firstReel && playback.clip !== secondReel &&
        playback.sound !== firstSound && playback.sound !== secondSound && playback.time > 0.1
    }, 4000)
    expect(screen.playback().clip).toBe("Reel 03")
    expect(screen.playback().sound).toBe("Reel 03")
    await preview.scrollPhone(10500)
    expect(visible("Break Prompt"), "A continuous scroll can also trigger a break").toBe(true)
    await preview.pinch("Use Phone")
    expect(visible("Break Prompt"), "Putting away the phone clears the break").toBe(false)
    expect(visible("Virtual Phone")).toBe(false)
    expect(screen.playback().soundPlaying, "Putting away the phone silences playback").toBe(false)

    await preview.pinch("Use Phone")
    for (const name of ["Reel 04", "Reel 05", "Reel 06", "Reel 01"]) {
      await waitFor(`${name} picture and matching sound`, () => {
        const playback = screen.playback()
        return playback.playing && playback.soundPlaying && playback.clip === name && playback.sound === name
      }, 4000)
      if (name !== "Reel 01") {
        const nextPage = screen.readPosition() + 1
        await preview.scrollPhone(650, 0.95)
        expect(screen.readPosition(), `Swiping from ${name} advances one clip`).toBe(nextPage)
      }
    }
    expect(screen.readPosition(), "The feed wraps to the start after six videos").toBe(6)
    await preview.pinch("Use Phone")

    const state = new FocusRemindersState()
    for (let tick = 0; tick <= 10; tick++) state.recordScroll(SAMPLE_APP, tick / 2)
    state.endScroll(SAMPLE_APP)
    expect(state.readScrollTime(35), "Exactly 30 seconds preserves previous effort").toBe(5)
    state.recordScroll(SAMPLE_APP, 35.1)
    expect(state.readScrollTime(35.1), "Over 30 seconds expires previous effort").toBe(0)
    for (let tick = 0; tick <= 8; tick++) state.recordScroll("Other feed", 36 + tick / 2)
    expect(state.readScrollTime(40), "Other feeds cannot add to the sample feed timer").toBe(0)

    const quickSwipes = new FocusRemindersState()
    for (let swipe = 0; swipe <= 11; swipe++) quickSwipes.recordScroll(SAMPLE_APP, swipe * 0.9)
    expect(quickSwipes.isBreakVisible(), "Short swipes count steadily without triggering before ten seconds").toBe(false)
    quickSwipes.recordScroll(SAMPLE_APP, 10.8)
    expect(quickSwipes.isBreakVisible(), "One movement per quick swipe can reach the threshold").toBe(true)

    const pauses = new FocusRemindersState()
    pauses.recordScroll(SAMPLE_APP, 0)
    pauses.recordScroll(SAMPLE_APP, 0.9)
    pauses.recordScroll(SAMPLE_APP, 4)
    expect(pauses.readScrollTime(4), "A longer pause does not count as scrolling").toBe(0.9)
    pauses.endScroll(SAMPLE_APP)
    pauses.recordScroll(SAMPLE_APP, 4.9)
    expect(pauses.readScrollTime(4.9), "Closing a phone panel cuts the current burst").toBe(0.9)
  }
}
