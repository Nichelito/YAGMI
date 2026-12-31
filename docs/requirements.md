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

| Screen | What it is for | Status |
|---|---|---|
| Today | What to do today, one progress bar, tick and fill in | Done |
| Habits | Add, organise, fill in past days, streaks, totals and graphs | Done |
| Plan | Inbox, then day, week or next three months. Drag tasks to a day or an hour | Done |
| Projects | Tasks that hold steps, with a deadline and progress | Done |
| Goals | A number to reach by a date, pace, grouped by dream, can be taken further | Done |
| Dashboard | What needs attention, balance between areas, momentum, activity | Done |
| Settings | Areas, progress bar, sound and animation, backup | Done |

Across the app: areas of life, emoji icons with search, sound and animation that can be turned off, dark mode, works offline after the first visit.

## After version 1

Linux desktop app (`.deb`), then Android, then sync between devices, then other users.

## Decisions

- **Browser version first**, published with GitHub Pages, so that changes can be tested within minutes.
- **Amounts:** a habit can count something, such as pages. Reaching the target makes it done. Minimum and bonus are optional. Anything entered adds to its total, even when it wasn't enough.
- **Momentum** moves 10% of the way towards 100 for each habit done (5% at the minimum, 15% at the bonus) and loses 10% for each miss, averaged over the habits of that day. An unfinished amount changes nothing. Today can only raise it.
- **Progress bar:** goes from dark blue to bright green. An unfinished amount fills its part of it. The gold line below shows targets reached, the gold outline shows bonuses, for habits with levels.
- **Balance wheel:** the share of planned habits kept in each area over the last 30 days.
- **Tasks and projects:** a task with a step becomes a project. Unfinished tasks move along to today and say which day they come from.
- **Goals:** "behind pace" means more than 10 points behind the share of time that has passed.
- **One task panel** for priority, time, area, project and goal, on click and on right-click.
- **Days per week or month:** a habit joins the day's count only once every remaining day is needed. Misses are counted when the week or month ends, and never for the one the habit was created in. Weeks start on Monday.
- **Streaks:** any level counts. Days that aren't planned are stepped over. Weekly and monthly habits count weeks and months.
- **Crescendo:** ticks close together each play the next note. After a pause, the day's climb is replayed up to the new note.
- **Areas:** Health, Relationship, Work and Fun by default. An item belongs to one area or none.
- **Ready for sync:** every record has a unique id and a last-edited time, and deletions are kept as markers. When two copies differ, the latest edit wins.
