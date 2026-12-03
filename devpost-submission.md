# Pause Please

An AR reminder Lens designed to help adults with ADHD notice when they’ve been scrolling for a while and decide what to do next.

## Inspiration

You open your phone to watch one short video. A few swipes later, you’ve lost track of time and the task you meant to start has slipped your mind. It’s a familiar moment for [many Gen Z users](https://www.pewresearch.org/internet/2025/11/20/americans-social-media-use-2025/), and it’s where the demo begins. In a [2023 lab experiment](https://doi.org/10.1145/3544548.3580778), participants were less likely to remember a planned action after a ten-minute TikTok break. A [2026 experiment with college students](https://pubmed.ncbi.nlm.nih.gov/42352735/) also found that watching short-form videos made it harder to remember a planned action in the lab.

Pause Please is designed for adults with ADHD who [find it hard to keep track of time and follow through on their own plans](https://www.nimh.nih.gov/health/publications/adhd-what-you-need-to-know). In a [study of everyday prospective memory](https://doi.org/10.1007/s12402-018-0273-x), adults with ADHD followed through on fewer self-assigned intentions than comparison participants. [NICE](https://www.nice.org.uk/guidance/ng87/chapter/Recommendations#terms-used-in-this-guideline) also lists written cues and movement breaks as examples of adjustments that can be tailored to a person’s needs. Those ideas shaped the Lens. When the feed pauses, it brings a task the wearer already chose back into view so they can decide what to do next.

## What it does

The demo begins in a virtual bedroom with an empty task list. You add something you actually want to do, set its deadline and priority, and estimate how long it’ll take. You can also set it to repeat daily. Then you open the virtual phone and scroll. After about ten seconds of accumulated scrolling, the feed pauses and the Lens suggests a stretch or a short walk. If a task is due, it appears just above the phone, where you’re already looking. With a pinch, you can start its countdown, snooze it, or mark it done. The full list stays behind the bell, and red, amber, and green cues carry separate labels for priority and deadline urgency in both the add-task flow and the list. The translucent panels pick up color from the room behind them, and a separate prompt offers a movement break after a seated interval.

## How I built it

| Tech stack | Role in the build |
| --- | --- |
| Lens Studio, SPECS 27 Interactive Preview, TypeScript | Built and ran the Lens, including task scheduling, countdowns, snoozes, and scroll timing. |
| Codex, Lens Studio MCP, CLAD | Connected Codex to Lens Studio through MCP and used the CLAD toolkit for scene authoring, UI wiring, and debugging. |
| InteractionKit, UIKit, Shader Graph | Handled pinch and drag input, built the task panels, and tinted the glass using the scene behind it. |
| Local MP4 and MP3 assets, `VideoTextureProvider` | Downloaded six clips for the simulated feed and imported them with separate audio tracks for playback on the virtual phone. |
| LEAF | Ran automated Preview scenarios for task entry, scroll reminders, and bedroom navigation. |
| Image generation, experimental SnapML | Generated the bedroom painting and prototyped a phone detector that still needs on-device testing. |

I used Codex to turn the demo flow into TypeScript components, wire them into Lens Studio through MCP, and iterate in Interactive Preview. CLAD guided the Lens Studio workflow, and LEAF let me check the full interaction from typing a task into an empty list to scrolling until the reminder appeared.

## What I tested

Lens Studio Preview checks covered task creation and status colors, how due tasks appear alongside the scrolling break, and bedroom navigation. The demo simulates scrolling and sitting, with shorter intervals for judging. Live app activity, real-world sitting detection, comfort on glasses, and clinical effectiveness remain untested.

## What’s next

For a first user study, I’d compare the spatial cue with a phone reminder that uses the same wording and timing. I’d look at whether adults with ADHD notice it, whether they start the task they chose, and how intrusive it feels. A separate, phone-free direction would explore whether [people in the early stages of Alzheimer’s](https://www.alz.org/help-support/caregiving/stages-behaviors/early-stage) find familiar, place-based cues useful, like a reminder by the door to take their keys. That would be designed and evaluated with people living with Alzheimer’s and their care partners.

## Try the demo

Open `project001.esproj` in Lens Studio and switch to **SPECS 27 Interactive Preview**. Select **+**, type a task such as “Review notes,” set **Deadline** to **Now** and priority to **High**, then save it. Add a second task with a later deadline to see it in **Upcoming**.

Select the phone icon and drag up repeatedly on the virtual phone. After about ten seconds of accumulated scrolling, the feed pauses, the movement prompt appears, and the due task shows up above the phone. Choose **Start task**, then open **Tasks** to see the active countdown. Try **Snooze** or **Done** when available. To see the separate sitting prompt, put the phone away, select **Walk to bed**, then **Sit on bed**, and stay seated briefly.

## Submission notes

For a two-minute video, use the first 15 seconds to introduce the scrolling moment and explain who the Lens is for. Take the next 30 seconds to add a task from the empty list and show priority and deadline separately. From 0:45 to 1:20, scroll until the feed pauses and the due task appears above it. Then start the timer and mark the task done. Use the last 15 seconds to summarize what the Preview demonstrates and what the first user study would test. Capture three screenshots showing task entry with both status colors, the break and due task above the phone, and the task panel with a countdown or the due and upcoming lists. The above-phone view can serve as the cover if the text stays readable at thumbnail size.

The [existing local recording](devpost/focus-reminders-video-demo.mp4) predates the current typography, status colors, and room updates. A current recording, final screenshots, and public demo, repository, and video links are pending. The workspace has no saved Devpost workflow state, so event registration and the official form fields, file types, and link requirements still need to be verified. This is a local draft.
