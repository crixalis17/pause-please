## Inspiration

You pick up your phone to watch one short video. A few swipes later, you’ve lost track of time and forgotten what you meant to do next. That’s where **Pause Please** begins. Short-form feeds are part of everyday life for many young adults. Pew found that roughly half of U.S. adults ages 18 to 29 use TikTok daily. Two lab studies also found that participants had more trouble remembering a planned action after watching short-form videos. [Pew Research Center](https://www.pewresearch.org/internet/2025/11/20/americans-social-media-use-2025/) · [2023 TikTok experiment](https://doi.org/10.1145/3544548.3580778) · [2026 study with college students](https://pubmed.ncbi.nlm.nih.gov/42352735/)

I designed the Lens for adults with ADHD who sometimes lose track of time or have trouble following through on their own plans. In one study, adults with ADHD remembered and carried out fewer of their self-chosen everyday intentions than the comparison group. NICE also gives written instructions and movement breaks as examples of adjustments that can be tailored to the individual. Those ideas shaped a simple design choice. **When the feed pauses, the Lens brings back a task you already chose, right where you’re looking.** [Everyday memory study](https://doi.org/10.1007/s12402-018-0273-x) · [NICE ADHD guidance](https://www.nice.org.uk/guidance/ng87/chapter/recommendations#terms-used-in-this-guideline)

## What it does

The demo starts in a virtual bedroom with an empty task list. Add something you actually want to do, give it a deadline and priority, estimate how long it’ll take, and set it to repeat daily if needed. Then pick up the virtual phone and scroll.

In the demo, the feed pauses after **10 seconds of accumulated scrolling** so you can try the reminder quickly. In everyday use, the threshold could be closer to **two minutes**, depending on the wearer’s preference. When the feed pauses, the Lens suggests a stretch or a short walk. If a task is due, it appears **just above the phone**, where your eyes already are. With a pinch, you can start the task timer, snooze the reminder, or mark the task done. The full list stays behind the bell, and labeled color cues help you tell a task’s priority from how soon it’s due. A separate stretch prompt can appear after a period of sitting, even with the phone put away.

## How I built it

I built the prototype in Lens Studio with TypeScript, using InteractionKit for pinch input and UIKit for the panels. A state model handles deadlines, timers, snoozes, and scrolling intervals. A shader picks up colors from the bedroom behind each panel to give it a translucent glass effect.

I used Codex to build the scheduling and scrolling logic, debug keyboard entry in Preview, refine the panels and bedroom, and run LEAF interaction tests. Starting with an empty list made the demo easier to follow. You can enter a task, see that same task come back above the phone, and decide what to do with it in one run. I used image generation for the coastal painting in the bedroom. The project also includes an experimental SnapML phone detector. The demo uses a virtual phone and rule-based timing, and the detector still needs testing on glasses.

## What I tested

I verified task creation and status colors, checked that due tasks appeared alongside the scrolling break, and tested navigation around the bedroom. Scrolling and sitting are simulated in Lens Studio Preview, with shorter intervals so judges can try both flows in one session. Live app activity, real-world sitting detection, comfort on glasses, and clinical effectiveness remain untested.

## What’s next

My first user study would compare the cue above the phone with a standard phone reminder using the same wording and timing. I’d ask whether adults with ADHD notice the cue, whether they start the task they chose, and how intrusive the reminder feels.

A separate, phone-free direction would explore whether familiar places can make reminders easier to act on for people in the early stages of Alzheimer’s. One example is a reminder by the door to take your keys. I’d design and evaluate that experience with people living with Alzheimer’s and their care partners. [Alzheimer’s Association guidance on early-stage caregiving](https://www.alz.org/help-support/caregiving/stages-behaviors/early-stage)
