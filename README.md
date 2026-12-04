# Pause Please

Pause Please is a Snap Specs Lens prototype that brings a task you chose back into view while you're looking at a phone. It also gives you a gentle nudge to move after you've been sitting for a while.

## Inspiration

Picture Eva, a young professional with ADHD who lives alone. She plans to put a load of laundry in before dinner, then opens a reel a friend sent her. One clip leads to another. When she finally looks up, the laundry basket is still there, and she has to ask herself what she was about to do.

That moment shaped the Lens. When the feed pauses, the task appears above the phone, where you're already looking. Research covered by *The Atlantic* suggests that rapidly switching between short videos can make it harder to remember an action you intended to take. [This Is Your Brain on Short-Form Video](https://www.theatlantic.com/health/2026/09/short-form-video-tiktok-brain-neuroscience/688632/)

## Run the demo

Open [`project001.esproj`](project001.esproj) in Lens Studio 5.25.1 and switch to **SPECS 27 Interactive Preview**.

1. Open **Tasks** with the notification bell. Select **Add task**, enter **Do laundry**, set the deadline to **Now**, and save.
2. Open the virtual phone. Swipe through the reels or leave the phone open. After 10 seconds, the feed pauses and the Lens shows a break prompt with the due task above the phone.
3. Put the phone away, reopen **Tasks**, and mark the task **Done**. The reminder also offers **Start task** to begin its estimated-duration countdown and **Snooze** to defer it.
4. Select **Walk to bed**, then **Sit on bed**. Once **Stand up** appears, stay seated for 15 seconds with the task panel closed. The Lens suggests stretching or taking a short walk.

## Repository structure

| Path | What it contains |
| --- | --- |
| [`project001.esproj`](project001.esproj) and [`Assets/Scene.scene`](Assets/Scene.scene) | Lens Studio project and authored scene, including the bedroom, virtual phone, and component inputs. |
| [`Assets/Scripts/`](Assets/Scripts) | TypeScript components. `FocusRemindersMain.ts` connects the demo controls to the reminder logic, `FocusRemindersState.ts` holds task and timer rules, and `FocusRemindersUI.ts` builds the panels. `FocusBedroom.ts` handles room navigation and simulated sitting, and `FocusPhoneScreen.ts` handles reel playback and swipes. |
| [`Assets/Scripts/Tests/`](Assets/Scripts/Tests) | LEAF scenarios and shared Preview interaction helpers. `LeafIndex.ts` registers the scenarios. |
| [`Assets/Scenery/`](Assets/Scenery) | Bedroom and phone models, artwork, and the six video and audio pairs in `Feed/`. |
| [`Assets/Glass/`](Assets/Glass), [`Assets/Icons/`](Assets/Icons), and [`Assets/Fonts/`](Assets/Fonts) | Backdrop shader and material, control icons, and typefaces. |
| [`Assets/PhoneDetection/`](Assets/PhoneDetection) | ONNX model and notices for the experimental SnapML phone detector in `FocusPhoneTracking.ts`. |
| [`Packages/`](Packages) and [`Plugins/`](Plugins) | Lens Studio dependencies, including InteractionKit, UIKit, and LEAF, plus the LEAF editor plugin. |
| [`devpost/design-brief.md`](devpost/design-brief.md) | Original interaction plan and prototype acceptance criteria. |

## How I built it

| Tool | How I used it |
| --- | --- |
| **Lens Studio and SPECS 27 Interactive Preview** | Built and checked the bedroom, virtual phone, and reminder placement as the wearer walks, sits, and uses the phone. |
| **Codex, CLAD, and Lens Studio MCP** | Used Codex to turn the design brief into TypeScript components. CLAD guided scene authoring and debugging. Through Lens Studio MCP, I inspected and updated scene properties, saved project changes, compiled scripts, and checked runtime logs. |
| **TypeScript, InteractionKit, and UIKit** | Implemented task scheduling, priorities, recurring tasks, timers, and snoozes in TypeScript. InteractionKit handled pinch and drag input, and UIKit provided the task editor, task list, and reminder controls. |
| **Shader Graph and image generation** | Built translucent panels that sample the scene behind them, and generated the coastal painting in the bedroom. |
| **Local MP4 and MP3 assets** | Imported six clips with matching audio tracks. The virtual phone plays them with Lens Studio's `VideoTextureProvider` and `AudioComponent`. |
| **SnapML** | Prototyped a camera-based detector for aligning the overlay with a physical phone. The detector still needs on-device validation. |
| **LEAF** | Automated Preview checks for task creation, scheduling and priority, task actions and countdowns, phone playback and reminders, bedroom navigation, and the sitting prompt. |

## Prototype scope

The demo uses a virtual feed and simulated sitting. Future integrations could use opt-in Screen Time signals from selected apps for phone reminders and activity data from an Apple Watch or compatible smart ring for movement reminders.
