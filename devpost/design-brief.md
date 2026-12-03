---
status: approved
---

# Design brief — Focus reminders for SPECS (working title)

## The one spatial moment

Someone with ADHD is sitting on their bed looking at their phone. When the Lens detects a scrolling limit or a priority task is due for attention, it shows a short break prompt or a grouped task reminder over the phone.

## Why it belongs on glasses

- The Lens draws in the world by placing the prompt over the phone where the person is already looking.
- The person can see the prompt and act on it while looking at their phone, with a pinch to open the task list or respond.

## Product or overlay

- Type — An overlay for phone use in the bedroom.
- Production signals to explore — Scrolling over time for a specific app, extended sitting or inactivity, and user-authored priorities and deadlines. Android screen-time data and other app integrations are possible extensions to investigate.
- Preview stand-in — Place a virtual phone in a bedroom scene. Use a pinch control on the virtual phone to start and stop simulated scrolling on a sample app (default). The simulation supplies the app identity and elapsed time. A separate Preview control can simulate extended sitting (default).
- Scrolling logic — A long session can reach the threshold on its own. Short sessions in the same app can also add up across an interruption, as in “scroll → do something else → scroll.” For the demo, use a 10-second threshold and carry progress across gaps of up to 30 seconds (defaults).

## Where things live

- The person is seated at the bed, looking slightly down at a virtual phone about 60 cm away (default).
- Reminder stack — Anchored just above the virtual phone. Use a card about 25 cm wide (default) with large, readable controls. When a break and priority reminders coincide, stack them and keep priority tasks grouped apart from the rest of the backlog.
- Task-list control — Start at the far-left corner of the phone overlay, within easy view. Check the final placement in Preview.
- Active-task control — Tuck it off to the side where it leaves the main view clear. Use the same task-list control to reach the active task (default).

## Hands and input

- Pinch the far-left button to open the task list and add a task. Set a title, deadline, priority, and estimated duration with controls usable in Preview. Allow a daily recurring task at a set time.
- Pinch **Acknowledge** to start a task’s estimated-duration countdown, **Snooze** to defer it, **Done** to complete it, or **Deny** to dismiss it. For an active task, use **Cancel** for the last action.
- For a daily recurring reminder that cannot be skipped, such as the learner’s tablet-reminder example, omit Deny and Cancel and keep the occurrence pending until marked Done. Snooze defers the prompt and preserves the occurrence (default).
- At ETA expiry, pinch **Acknowledge** again to restart the full duration, or use Snooze, Done, or Cancel where available.
- Targets are big and highlight when aimed at.

## When things show

- Break prompt — Show a brief stretch or walk prompt when the scrolling counter reaches its limit or the sitting signal fires. A pinch dismisses it (default).
- Priority task reminders — Show an unstarted task when the clock reaches its deadline minus its estimated duration (default). Show a fixed-time daily reminder at its scheduled time (default). When tasks share a deadline, put the higher user-assigned priority first. Use the longer estimated duration first when both the deadline and priority match (default). Keep the priority group together. The full backlog appears when the person opens the list.
- Active task — Hide the reminder card once the person acknowledges the task. Keep early completion available through the side control. Resurface the reminder at ETA expiry if the task is still active. For the demo, use a five-second snooze (default).
- If a break prompt and priority tasks are both due, show both in the same stack over the phone.

## Done criteria

Each one can be checked in Lens Studio's preview.

1. **Scrolling detection.** Simulate one long scroll on the virtual phone and see a prompt to stretch or walk at the threshold. Reset and repeat with two short sessions on the same sample app, with a pause between them. The first short session leaves the prompt hidden and the second triggers it when the combined duration reaches the threshold. Trigger the simulated sitting signal and see the same break prompt.
2. **Task actions and ETA.** Acknowledge a task to start the timer. Open the side control to mark it done early. For a second task, let the ETA expire, snooze the reminder, then acknowledge it again to restart the full countdown. Deny or cancel a regular task. Confirm a recurring tablet reminder offers completion and snooze, with the occurrence still pending after snooze.
3. **Task creation.** Pinch the far-left button, add a task with a title, deadline, priority, and estimated duration, and see it in the task list.
4. **Scheduling and prioritization.** Add two tasks with the same deadline and different priorities. Verify that the higher-priority task appears first when both are due. With the same priority and deadline, verify that the longer estimate comes first. Trigger a break while tasks are due and check that the overlay shows the break and priority group together.

## Out of scope

- Live app monitoring, real-world scrolling or sitting detection, and production app integrations.

## Risks and open questions

- Final placement of the far-left control is open. Check that it stays easy to find while looking down at the phone.
- Production still needs a way to identify app activity, measure sitting, align the overlay to a real phone, and tune thresholds. Comfort and hand tracking on real glasses are feel unproven.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
