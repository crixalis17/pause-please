import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {FocusSchedulingPriority} from "./FocusSchedulingPriority"
import {FocusScrollingDetection} from "./FocusScrollingDetection"
import {FocusTaskActionsEta} from "./FocusTaskActionsEta"
import {FocusTaskCreation} from "./FocusTaskCreation"
import {FocusTasksReach} from "./FocusTasksReach"
import {FocusBedroomPhone} from "./FocusBedroomPhone"
import {FocusIdleSitting} from "./FocusIdleSitting"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "focus_scrolling_detection", typename: FocusScrollingDetection.getTypeName()},
    {id: "focus_task_actions_eta", typename: FocusTaskActionsEta.getTypeName()},
    {id: "focus_task_creation", typename: FocusTaskCreation.getTypeName()},
    {id: "focus_schedule_priority", typename: FocusSchedulingPriority.getTypeName()},
    {id: "focus_tasks_reach", typename: FocusTasksReach.getTypeName()},
    {id: "focus_bedroom_phone", typename: FocusBedroomPhone.getTypeName()},
    {id: "focus_idle_sitting", typename: FocusIdleSitting.getTypeName()},
  ]
}
