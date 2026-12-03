import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {ElementContent} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {FocusPhoneScreen} from "../FocusPhoneScreen"
import {expectLabel, FocusPreviewInteractor, label, objectNamed, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusBedroomPhone extends Scenario {
  async run(): Promise<void> {
    const preview = new FocusPreviewInteractor()
    await waitFor("bedroom navigation", () => label("Room Move") === "Walk to bed", 2000)
    const room = objectNamed("Bedroom").getTransform()
    const entry = room.getWorldPosition()
    const bell = objectNamed("Tasks")
    const bellContent = bell.getComponent(ElementContent.getTypeName()) as ElementContent
    expect(visible("Pending Tasks Badge"), "The bell starts empty").toBe(false)
    await preview.addDueTask("Review notes", {high: true})
    await preview.addDueTask("Pack bag")
    const highIcon = bellContent.leadingIcon
    expectLabel("Pending Tasks Count", "2")
    expect(visible("Virtual Phone"), "Phone starts out of view").toBe(false)
    expect(visible("Reminder Stack"), "Pending tasks stay in the bell while idle").toBe(false)

    const camera = WorldCameraFinderProvider.getInstance().getComponent()
    const cameraTransform = camera.getTransform()
    const initial = cameraTransform.getWorldRotation()
    const bellProjection = () => camera.worldSpaceToScreenSpace(bell.getTransform().getWorldPosition())
    const beforeTurn = bellProjection()
    try {
      cameraTransform.setWorldRotation(initial.multiply(quat.fromEulerAngles(0, Math.PI / 6, 0)))
      await waitFor("the bell to keep its viewport position after the head turn",
        () => bellProjection().distance(beforeTurn) < 0.02, 1400)
      expect(room.getWorldPosition().distance(entry), "The room stays in place on a head turn").toBeLessThan(0.1)
    } finally {
      cameraTransform.setWorldRotation(initial)
    }

    const startPosition = cameraTransform.getWorldPosition()
    const roomRotation = room.getWorldRotation()
    const startEye = roomRotation.invert().multiplyVec3(startPosition.sub(entry))
    // Shift the room to exercise relative head displacement while the simulator
    // owns the camera transform.
    const roomAt = (x: number, z: number) => entry.sub(roomRotation.multiplyVec3(new vec3(x, 0, z)))
    const movePreview = async (x: number, z: number) => {
      room.setWorldPosition(roomAt(x, z))
      await sleep(100)
    }
    const currentEye = () => roomRotation.invert().multiplyVec3(
      cameraTransform.getWorldPosition().sub(room.getWorldPosition())
    )
    try {
      await movePreview(80, 0)
      expect(Math.abs(currentEye().x + 108), "Walking toward the bed stops at its edge").toBeLessThan(1)
      room.setWorldPosition(entry)
      await movePreview(0, 55)
      await movePreview(300, 55)
      expect(currentEye().x - startEye.x, "The aisle across the foot of the bed is walkable").toBeGreaterThan(290)
      expect(room.getWorldPosition().distance(roomAt(300, 55)), "Walking through the clear aisle needs no correction").toBeLessThan(1)
      await movePreview(500, 55)
      expect(currentEye().x, "Walking into the side wall stays inside the bedroom").toBeLessThan(250)

      await movePreview(220, -130)
      await movePreview(220, -230)
      expect(Math.abs(currentEye().z + 77), "Walking toward the desk stops at its front edge").toBeLessThan(1)
      await movePreview(220, -70)
      await movePreview(256, -70)
      await movePreview(256, -145)
      expect(Math.abs(currentEye().z + 21), "Walking toward the chair stops at its back edge").toBeLessThan(1)
    } finally {
      room.setWorldPosition(entry)
      await sleep(120)
    }

    await preview.pinch("Tasks")
    expectLabel("Backlog Task 1", "Review notes")
    await preview.pinch("Backlog Done 1")
    expectLabel("Pending Tasks Count", "1")
    expect(bellContent.leadingIcon === highIcon, "Completing the last high-priority task clears the warning color").toBe(false)
    await preview.pinch("Close Tasks")
    await preview.pinch("Room Move")
    await waitFor("arrival at the bedside", () => label("Room Move") === "Sit on bed", 4000)
    const bedside = room.getWorldPosition()
    expect(bedside.distance(entry), "The walk moves the first-person viewpoint").toBeGreaterThan(80)
    await preview.pinch("Room Move")
    await waitFor("seated view", () => label("Room Move") === "Stand up", 1600)
    expect(room.getWorldPosition().y - bedside.y, "Sitting lowers the first-person viewpoint").toBeGreaterThan(35)
    expect(visible("Reminder Stack"), "Sitting alone does not trigger a nudge").toBe(false)

    await preview.pinch("Use Phone")
    const screen = objectNamed("Focus Reminders UI").getComponent(FocusPhoneScreen.getTypeName()) as FocusPhoneScreen
    expect(visible("Virtual Phone")).toBe(true)
    expect(visible("Priority Reminders"), "Phone opens without a task popup").toBe(false)
    expect(screen.readPosition(), "Opening the phone leaves the feed still").toBe(0)
    await preview.pinch("Use Phone")
    expect(visible("Virtual Phone")).toBe(false)
    expect(visible("Reminder Stack")).toBe(false)
    expect(screen.readPosition(), "Putting away the phone does not move the feed").toBe(0)
    await preview.pinch("Room Move")
    await waitFor("standing", () => label("Room Move") === "Sit on bed", 1600)
    await preview.pinch("Room Return")
    await waitFor("back at the entrance", () => label("Room Move") === "Walk to bed", 2500)
    expect(room.getWorldPosition().distance(entry), "Walk back returns to the entrance").toBeLessThan(1)
  }
}
