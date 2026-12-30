# Requirements

A living document. We update it as we decide things.

## Goal

An app you keep coming back to because it makes your progress visible: sticking to habits, finishing tasks, moving projects forward and getting closer to your dreams.

## Principles

- **A pull you'd still be glad about in a year.** Reward what was done. No guilt. A streak can break, but the best one is kept and momentum carries on.
- **Open source** under GPL-3.0.
- **Offline first.** Data lives on the user's device.
- **No custom artwork needed.** Animation, sound, buttons and graphs, all made in code.

## Version 1

| Feature | Status |
|---|---|
| Habits on chosen weekdays, or a number of days per week or month | Done |
| Three levels per habit: minimum, target, bonus | Done |
| Icon and colour per habit, drag to reorder | Done |
| Areas of life for habits and tasks, editable | Done |
| Current and best streak per habit | Done |
| Tasks, for today or later | Done |
| Sound, emojis and animation on every tick, can be turned off | Done |
| Momentum score, activity calendar, last 7 days per habit | Done |
| Backup: save and load | Done |
| Works offline after the first visit | Done |
| Simple ways to organise tasks | Next |
| Weekly view, with tasks moved by drag and drop | Next |
| Dreams that hold projects, projects that hold tasks, each in an area | After that |
| Habits that feed a dream | After that |
| Progress per dream and per project, weekly trends | After that |

## After version 1

Linux desktop app (`.deb`), then Android, then sync between devices, then other users.

## Decisions

- **Browser version first**, published with GitHub Pages, so that changes can be tested within minutes.
- **Momentum** moves 10% of the way towards 100 for each habit done (5% at the minimum, 15% at the bonus) and loses 10% for each miss, averaged over the habits of that day. Today can only raise it.
- **Days per week or month:** a habit joins the day's count only once every remaining day is needed. Misses are counted when the week or month ends, and never for the one the habit was created in. Weeks start on Monday.
- **Streaks:** any level counts. Days that aren't planned are stepped over. Weekly and monthly habits count weeks and months.
- **Crescendo:** ticks close together each play the next note. After a pause, the day's climb is replayed up to the new note.
- **Areas:** Health, Relationship, Work and Fun by default. An item belongs to one area or none.
- **Ready for sync:** every record has a unique id and a last-edited time, and deletions are kept as markers. When two copies differ, the latest edit wins.
