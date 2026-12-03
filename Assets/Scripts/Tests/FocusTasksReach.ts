import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {withTimeout} from "Leaf.lspkg/Utils/common/Utils"
import {canPinch, control, objectNamed, visible, waitFor} from "./FocusPreviewInteractor"

@component
export class FocusTasksReach extends Scenario {
  async run(): Promise<void> {
    await waitFor("top-left Tasks button", () => canPinch("Tasks"), 2000)
    const tasks = control("Tasks")
    const tasksPosition = tasks.getTransform().getWorldPosition()
    const scrollPosition = objectNamed("Virtual Phone").getTransform().getWorldPosition()
    expect(tasksPosition.x < scrollPosition.x, "Tasks sits left of the phone control").toBe(true)
    expect(tasksPosition.y > scrollPosition.y, "Tasks sits above the phone control").toBe(true)

    const hand = createIKInteractor({avatar: {debugOverlay: false}, body: {fallback: undefined}})
    await withTimeout(hand.ready, 12000, "LEAF simulation avatar did not load")
    const camera = WorldCameraFinderProvider.getInstance().getComponent().getTransform()
    const initialRotation = camera.getWorldRotation()
    // Look toward the corner before raising a hand into the tracking field.
    const back = camera.getWorldPosition().sub(tasksPosition).normalize()
    camera.setWorldRotation(quat.lookAt(back, vec3.up()))
    try {
      await withTimeout(hand.trigger(tasks, "left"), 12000, "LEAF left-hand pinch did not finish")
    } finally {
      camera.setWorldRotation(initialRotation)
    }
    expect(visible("Task List"), "Simulated left-hand pinch opens Tasks").toBe(true)
  }
}
