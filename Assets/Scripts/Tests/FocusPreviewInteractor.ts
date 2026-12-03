import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {ElementContent} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {TextInputField} from "UIKit.lspkg/Scripts/Components/TextInputField/TextInputField"

export function control(name: string) {
  const target = findInteractableByName(name, undefined, true)
  if (!target) throw new Error(`Active pinch target "${name}" could not be found`)
  return target
}

export function canPinch(name: string): boolean {
  return Boolean(findInteractableByName(name, undefined, true))
}

export function objectNamed(name: string): SceneObject {
  const object = findSceneObjectByName(name)
  if (!object) throw new Error(`Preview object "${name}" could not be found`)
  return object
}

export function visible(name: string): boolean {
  return objectNamed(name).isEnabledInHierarchy
}

export function label(name: string): string {
  const object = objectNamed(name)
  if (!object.isEnabledInHierarchy) return ""
  const content = object.getComponent(ElementContent.getTypeName()) as ElementContent
  if (!content) throw new Error(`UIKit label "${name}" could not be found`)
  return content.text
}

export function expectLabel(name: string, expected: string): void {
  expect(label(name), name).toBe(expected)
}

export function expectLabelIncludes(name: string, expected: string): void {
  const actual = label(name)
  expect(actual.includes(expected), `${name}: "${actual}" must include "${expected}"`).toBe(true)
}

export async function waitFor(description: string, predicate: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = getTime() + timeoutMs / 1000
  while (!predicate()) {
    if (getTime() >= deadline) throw new Error(`Timed out waiting for ${description}`)
    await sleep(80)
  }
}

export class FocusPreviewInteractor extends DefaultLeafInteractor {
  constructor() {
    super("Focus reminders LEAF interactor")
    this.eventTimeoutMs = 3000
  }

  async pinch(name: string): Promise<void> {
    await this.trigger(control(name))
    await sleep(70)
  }

  async enterTaskTitle(title: string): Promise<void> {
    const field = objectNamed("Task Title").getComponent(TextInputField.getTypeName()) as TextInputField
    field.text = title
    await sleep(80)
  }

  async addDueTask(title: string, options: {high?: boolean; daily?: boolean} = {}): Promise<void> {
    await this.pinch("New Task")
    await this.enterTaskTitle(title)
    if (options.daily) {
      await this.pinch("Daily")
      await this.pinch("Required")
    } else {
      for (let choice = 0; choice < 4; choice++) await this.pinch("Deadline")
      expectLabel("Deadline", "Deadline Now")
    }
    if (options.high) await this.pinch("Priority")
    await this.pinch("Save Task")
    expect(visible("Task Editor"), "Saving the task closes the editor").toBe(false)
  }

  async scrollPhone(durationMs: number, frameDistance = 0.09): Promise<void> {
    await this.drag(control("Screen"), new vec3(0, frameDistance, 0), durationMs)
    await sleep(150)
  }
}
