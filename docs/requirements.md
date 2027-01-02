# Requirements

A living document. We update it as we decide things.

## Goal

An app you keep coming back to because it makes your progress visible: sticking to habits, finishing tasks, moving projects forward and getting closer to your dreams.

## Principles

- **A pull you'd still be glad about in a year.** Reward what was done. No guilt. A streak can break, but the best one is kept and momentum carries on.
- **Open source** under AGPL-3.0: anyone who shares a modified version, or runs one as an online service, must offer its users the code.
- **Offline first.** Data lives on the user's device.
- **No custom artwork needed.** Animation, sound, buttons and graphs, all made in code.

## Version 1

Each screen has one job.

| Where | Screen | What it is for |
|---|---|---|
| | Today | Any day: a greeting, the Day Score, habits as lines, tasks, the frog (the one thing of the day), the progress bar, momentum, the week and the month |
| | Dashboard | What needs attention, balance between areas, momentum, days on fire, the Day Score of the last 3 months, the Pomodoro rounds of the last 30 days, activity |
| Activity | Projects | Tasks that hold steps, and persistent lists that never finish. A card shows the three open tasks that come first, and how many more there are |
| Activity | Tasks | Every task in one list, in columns you choose. Press a column name to sort |
| Activity | Calendar | Inbox, then day, week, month or the next three months. Drag tasks to a day or an hour |
| Structure | Vision | The life statement, and dreams with a picture and a story |
| Structure | Goals | A number to reach by a date. Complete it, or go further with a next stage |
| Structure | Habits | Add, arrange, fill in past days, streaks, totals and graphs |
| Tools | Notes | Your own notes, last changed first, pinned ones on top. Simple formatting. The filter also shows those of tasks, projects, goals, habits or visions. Archive and trash are below the search |
| Tools | Timers | One clock at a time: stopwatch, timer or a routine of steps. Linked to anything, it writes down the time spent. The logs are the fourth tab |
| Tools | Journal | Entries that answer the questions of a template. Two earlier sentences on top, squares for the last 18 weeks, and a list to filter, sort, group and search, with an archive and a trash |
| Top right | Holiday mode | The palm tree: pauses habits, streaks and momentum until it is pressed again |
| Top right | Settings | Name, theme, dates and times, areas, colours, menu, backup |

Across the app: a press opens an item and shows what it is linked to, a right-click (or holding, on a phone) edits it. Projects, Tasks, Goals, Habits and Journal share one bar to filter, sort, group and save views. Dark and light theme, emoji with search, sound in three levels, animation that can be turned off, works offline after the first visit.

## Later

The order of work is in [handoff.md](handoff.md).

- **Achievements**
- **Exercise:** workouts with sets, repetitions and weights
- **Encryption** of the space, first with a passphrase on the device, later perhaps with a hosted sync. Turning it on must not mean starting over
- Android, then sync between devices, then other users

## Decisions

- **Browser version first**, published with GitHub Pages, so that changes can be tested within minutes.
- **Links:** vision, then goal, then project, task and habit. A linked item takes its colour and area from what it is linked to, until it is unlocked. Emojis are never passed on. New items without a link start grey.
- **Feeding a goal:** a habit can count towards its goal, from the day it is connected. It then shares the goal's unit. Unlocking the unit stops the feeding, and what was counted stays counted.
- **Must and Nice-to:** Musts and tasks make up the day's 100% and momentum. Nice-tos can only add, a little.
- **How often:** daily, weekly, monthly or every few days, with the days it shows up. An amount is meant each time, or in total for the week or month. A habit counts against a day only on its last chance.
- **Weeks of a habit:** chosen days that touch across the start of the week are one slot. A review on Sunday or Monday therefore counts once for each week.
- **Every few days:** counted from the last time it was done. It stays until it is done, and is missed after a fifth of the interval more.
- **Changing a habit** adds dated rules. They count from that day, and the past keeps its own. A deleted habit stays in the history.
- **Momentum:** each Must done moves it 10% of the way towards 100 (5% at commit, 15% at the bonus). Each miss costs a tenth. Musts of a day are averaged. Today can only raise it, so it settles at the share of Musts kept.
- **Trend:** up once today is ahead of yesterday, otherwise the direction of the last finished days. Down only after three falling days.
- **Ranks:** 0 Hesitant, 10 Initiator, 25 Builder, 50 Relentless, 90 ON FIRE. Real quotes carry their source and were checked against it.
- **Clicks:** left click opens an item, or ticks it. Right-click edits it, and types an amount on a habit's day. On a phone, holding and letting go is a right-click, holding and moving drags.
- **Life areas** to start with: Health, Work & Craft, Relationship, Learning, Spirituality, Fun. All can be changed.
- **The frog** belongs to a day, not to a task, so no form shows it. It is always on top of its day. Unfinished, it moves along to the next day, unless that day has its own: then it is a normal overdue task. Planning the task for another day gives the frog back.
- **Order of a day's tasks:** the frog, overdue ones, the rest, finished ones. "Due" goes by date, time, then priority. "Priority" goes by priority, date, then time.
- **Going further** keeps the same goal and adds a stage. The card shows the last one reached, the window shows all of them on a graph.
- **Completing a goal or vision with open items** asks first. Completed anyway, those items lose the link and keep their colour and area. Completed things leave the filters and rest in a closed list.
- **Views:** groups of rules joined by "or where", rules in a group joined by "and". Today follows the sorting and grouping of Habits, not its filters. An own order can only be dragged while sorting by it. Dragging to another group changes what that group stands for.
- **Notes** are records of their own, linked to at most one item. An item can have several. The first line is the title, and has a field of its own. Title, bold, italic, lists, checklists and links, nothing more: no folders, tags, pictures or links between notes. Pinning and archiving don't count as a change.
- **Archive and trash:** notes on something finished, reached, achieved or ended go to the archive by themselves, and come back when it is reopened. Archiving and putting back also work by hand, and then that counts. Deleted notes, and notes on something deleted, stay in the trash for 30 days.
- **Journal:** one entry of each type for a day, today or earlier. Entries sort by the day they are about. Left click reads, right-click edits. An entry can only be completed when its mandatory fields are filled. Until then it is saved and marked incomplete. An entry without a word isn't kept, unless it was completed. Mandatory fields carry a red *. Every entry shows the colour of its type.
- **Archive and trash of the journal:** only by hand. Archived entries still count everywhere. Entries in the trash count nowhere, and are gone after 30 days. Restoring never overwrites a newer entry of the same day.
- **Types** are the templates to choose from. Day Score, Wins, Gratitude and Analog are always on top and can only be hidden. The others can be hidden or deleted for good, and what was written with them stays. All can be duplicated, which copies everything but title and emoji, and dragged into an own order within their part. Only the original four feed Today, the Dashboard and the quotes.
- **Templates** have a title, and if wanted a subtitle and a description, then at least one question with at least one field, text or number. Changing one never touches entries that exist, except for emoji and colour.
- **Day Score:** 1 to 5. On Today these are five emojis that change every day, everywhere else a number. Before 17:00 Today only offers it, from then on it asks. Afterwards come Wins and Gratitude, with one note, three notes, then a whole run. Settings decides which of the three are asked. Any day with a score counts on the Dashboard, and days without one are left out.
- **Quotes from oneself:** on top of the journal, one sentence from earlier Wins and one from earlier Gratitude. Complete entries only. They change when the app starts and every two hours.
- **Today's title** is a random sentence with the user's name, the same until the app starts again or a new day begins.
- **Sounds:** none, minimalist (only for what gets done) or full (also quiet ones for menus, buttons, opening, dragging and deleting). Full is the standard.
- **Fields with a limit** show how many characters are left, small, on the lower right edge. In longer texts from 400 on, redder and redder until 20, in names for the last 20 only, and for the last third of very short ones. At 0 it is bold, and nothing more can be typed. Notes, free journal texts and the story of a vision have no limit.
- **Anything that deletes is red,** and whatever can't be taken back asks first. Examples in name fields change every time, and don't repeat until all were shown.
- **Overdue tasks** move along to today. The days they were left open are remembered, so past days stay honest.
- **Balance wheel:** the share of planned habits kept in each area over the last 30 days. Nice-tos can add up to 10 points.
- **Crescendo:** ticks close together each play the next note. After a pause, the day's climb is replayed up to the new note.
- **Pictures** are kept inside the app, shrunk to a light JPG. A small animated GIF stays as it is.
- **On Linux, everything is in a vault:** a folder the user chooses, with files anyone can read. Every change is saved there right away, settings included. Notes and journal are in there as text files too, to read and keep without the app. There can be several vaults, and they never mix. Before the first change of a day, the app keeps a dated copy to go back to.
- **When something goes wrong, the app says so, briefly, and only then:** a save that failed (what was typed stays), an entry that can't be read (left out, not deleted), a page that can't be shown (the rest goes on working), a new version while the app is open. Going back with unsaved words asks first.
- **On a phone, the main thing comes first:** habits before their charts, the day before the inbox.
- **Data from before version 5** came from early tests and isn't read any more. From then on, everything entered survives every update.
- **Ready for sync:** every record has a unique id and a last-edited time, and deletions are kept as markers. When two copies differ, the latest edit wins.

### Timers

- **One clock in the whole app.** Stopwatch, timer or routine, running, paused or waiting for an answer. Going to another clock tab, or starting one from an item, is blocked by a message with only OK. Logs stays open. A small clock in the top bar shows it on every page.
- **Time goes by the clock on the wall,** so it is right after closing the app, sleeping or reloading. A session counts for the day it started. Coming back to a running one offers "Go to Timer" and "Stay here".
- **Three places for the buttons:** on the left what throws the time away (Reset, Delete), which asks first. In the middle start and pause. On the right Lap while a stopwatch runs, Skip while a routine runs, and Finish on pause.
- **Stopwatch:** grows from 0s00 to hours, in hundredths. It can ring every so often, which is off to start with. **Timer:** typed on a number pad that fills up from the seconds, so 8000 is 80 minutes.
- **Nothing is logged by itself.** At the end, one window shows what will be added to each linked item, as an addition ("Today 20 → 85 min"), with Save and Discard. Time units are filled in, other amounts are asked for, and a habit without an amount can be ticked.
- **Without a link, nothing can be saved,** except for a Pomodoro, because the Dashboard counts it. A timer or a routine that ends without a link only offers Stop, +1:00 (timer) and Link it.
- **Links:** several for one clock, before, during and at the end. Each item gets its own time, the session counts once. The time of a step also shows on its project, goal and vision, never twice. The linking window offers the five most used, then the five most pressing, then a search in everything open, and a way to create something. Finished things aren't offered.
- **Ringing** goes on until it is answered, for at most 5 minutes. Timers ring even when the sounds of the app are off. The choice is 20 sounds made in code, no sound, or one's own files, cut to 30 seconds and made smaller.
- **Routines** are steps in a row. A step has a name, an emoji, a colour, a time or none, a sound for when it starts, links, and whether it waits for Continue at its end. A Repeat box does what is in it several times, with a rest between if wanted, and can hold one more Repeat box. While it runs, the clock has the colour and the emoji of the step.
- **Breaks count** as time spent. Waiting for Continue doesn't, and neither does what is skipped. A skipped focus step is no Pomodoro round.
- **Ready-made:** one Pomodoro round (25 + 5) and a full Pomodoro (four rounds, the last break is 15, each round waits for Continue) are fixed: only emoji and colour change, and they can be hidden. Tabata (5 sets of 8 × 20 + 10 seconds, a minute between the sets) and box breathing (8 × 4 × 4 seconds) start with 10 seconds to get ready, and can be changed or deleted.
- **Groups** hold routines. There are none until one is made, and deleting one keeps its routines. The two Pomodoros stay above the line.
- **Logs** can be added, changed and deleted by hand. When that would change a habit or a goal, a message says what it does, and offers to change only the log. Logs of something deleted stay, with its name.

### Pending

- **A task or a project can be pending:** waiting for something, in words or another item, with a reminder date if wanted. It carries ⏳ and keeps its place, but doesn't count for the day, unless it gets done. It shows on its day, when overdue, and from its reminder on. The steps of a pending project rest with it.
- When what it waits for is finished or deleted, it opens again, with a message. If its day has passed, it is overdue. The days it waited never count against a past day.
- A pending task can't be the frog. Trying says so, and offers to make it active.

### Holiday mode

- A switch, without dates. From the day it is pressed until the day it is pressed again, both included, no habit is due, and momentum, streaks and days on fire stand still. What is done anyway counts. Pressed twice on one day, it never happened.
- A week or a month with a holiday in it can't be missed, and "every few days" waits. Goals leave those days out of their pace.
- Tasks go on as always, overdue ones too. The day has no progress bar, and its share is left out of the week and the month, with a small palm tree instead.
