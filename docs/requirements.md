# Requirements

A living document. We update it as we decide things.

## Goal

An app you keep coming back to because it makes your progress visible: sticking to habits, finishing tasks, moving projects forward and getting closer to your dreams.

## Principles

- **A pull you'd still be glad about in a year.** Reward what was done. No guilt, and no streak that resets to zero.
- **Open source** under GPL-3.0.
- **Offline first.** Data lives on the user's device.
- **No custom artwork needed.** Animation, sound, buttons and graphs, all made in code.

## Version 1

| Feature | Status |
|---|---|
| Habits, with chosen weekdays | Done |
| Tasks, for today or later | Done |
| Sound and animation on every tick, both can be turned off | Done |
| Momentum score | Done |
| Activity calendar, last 7 days per habit | Done |
| Backup: save and load | Done |
| Works offline after the first visit | Done |
| Dreams that hold projects, projects that hold tasks | Next |
| Habits that feed a dream | Next |
| Progress per dream and per project, weekly trends | Next |

## After version 1

Linux desktop app (`.deb`), then Android, then sync between devices, then other users.

## Decisions

- **Browser version first**, published with GitHub Pages, so that changes can be tested within minutes.
- **Momentum** moves 10% of the way towards 100 on a day when every planned habit is done, and towards 0 on a missed day. Today never lowers it before the day is over.
- **Ready for sync:** every record has a unique id and a last-edited time, and deletions are kept as markers. When two copies differ, the latest edit wins.
