# Handoff

Written on December 31, 2026, for whoever continues this project, human or AI. The code it describes is the release "Faster and sturdier".

Read this first, then [requirements.md](requirements.md), which holds the screens, the rules and the decisions. When something changes, update these two files, so that they stay true.

The previous AI wrote both the code and this document. Take what is said here about what the app must do as agreed with its owner. Take what is said about how it was built as a description, not as advice.

## The plan, in this order

The owner of the project, Nichelito, set this sequence. **The next step is step 3.**

### 1. Full audit of the code: done

The structure is sound and can carry the plan. The weak spots were speed with years of data, and what happens when something goes wrong.

### 2. Decide what to do with the findings: done

Agreed and built: everything under the hood that changes no function and no layout, see "Faster and sturdier" below.

Agreed to leave as it is: the **Dashboard**. It repeats parts of Today, and Nichelito wants to keep it that way. Nothing gets removed from a page for the sake of tidiness.

Left for when the Linux app is made, because it has to do with moving and restoring data:

- **Loading an older backup doesn't bring back what was deleted since.** The deletion counts as the latest edit. Wanted: a list of what was recently deleted, and a choice to go back to exactly what a backup holds.
- **Settings don't come along to a new device.** Theme, menu and saved views are in the backup, but are only used if nothing was chosen yet, and closing the welcome window already counts as a choice. Keeping them with the data would solve it.
- **A name typed in the welcome window wins over the life statement in a backup** that is loaded after it.

### 3. Choose the direction, together

- Either make an installer (`.deb`) for Linux Mint, see "The Linux app" below.
- Or continue with feedback. In that case, pick up at "The last tests that were asked for" below.

### 4. Continue

Feedback, improvements, enhancements and new features. Named so far, in no fixed order:

- Better note taking: a simple formatting toolbar, `.md` files, several notes on one item
- Updates from within the app
- Encryption of the space
- Timers, under Tools: countdown, stopwatch, intervals (Pomodoro, Tabata, box breathing, your own)
- Quick journal: rate the day, a note, three wins or lessons
- Achievements
- Later: Android, sync between devices (perhaps a hosted, encrypted one), then other users

## What exists

The app is live at https://nichelito.github.io/YAGMI/ and everything in "Version 1" of [requirements.md](requirements.md) is built. It runs in the browser only, and keeps its data in the browser's own storage, with a backup file to save and load.

How it came to be:

| Release | What it brought |
|---|---|
| `f12368c` | Habits, tasks, momentum, activity, backup |
| `4b59e83` | Flexible habits, three levels, streaks, areas of life, the day's crescendo of sounds |
| `e5928e8` | Seven screens, amounts with units, progress bar, balance wheel, emoji search |
| `20a155d` | Visions, links between everything, Must and Nice-to, habits as lines, ranks and quotes, calendar, menu groups, light and dark theme |
| `577e708` | The frog, windows to view and edit, goal stages, notes, saved views, menu editor, new life areas |
| Faster and sturdier | No new functions. Fast with years of data, clear messages when something goes wrong, old conversions removed, full tests before publishing |

### What was tested, and what wasn't

Tested in Chrome, on a computer and at phone size: every feature, both themes, working offline, moving a backup to another browser, updating from the version before with data in it, failed saves, unreadable entries, and five years of data on a slowed down computer.

Never tested: Firefox, Safari, a real phone and screen readers. Nobody has confirmed how the frog's croak sounds.

## The last tests that were asked for

Nichelito has **not yet reviewed the release with the frog** (`577e708`). This is what was suggested to try. If step 3 goes towards feedback, resume here.

- **The frog:** drag it onto a task, or click it to pick from a list. Then finish that task. Does the croak sound right?
- **Clicks:** left click opens an item with its links, graphs and note. Right-click edits it, with a single click. On a phone, hold and let go to edit.
- **Goals:** a goal continued with "Go further" is one goal, with its stages on a graph.
- **Notes:** under Tools. Only standalone notes show, until other kinds are ticked.
- **Views:** the same Filter, Sort by, Group by and saved views on Projects, Tasks, Goals and Habits.
- **Menu:** Settings, then "Edit the menu", and drag pages in and out of groups.

Choices the previous AI made on its own in that release, still to be confirmed:

- Clicking the frog also lets you type a new task, which becomes that day's frog.
- Tasks have no emoji. A small coloured dot shows when a task has a colour.
- Default life areas that had been edited were left as they were.
- On Today, left click on a habit ticks it. Its graphs open from the Habits page.
- Dragging to another group works only where it makes sense, so not into "Overdue".

## The Linux app: needs, and what is known

Discussed, not decided. Nothing of it is built.

**What Nichelito needs**

- To use it on Linux Mint, outside the browser, as their real space.
- Certainty that the files are on their own drive, and can't disappear through a quirk of a browser. Without that, they won't take the app seriously.
- No daily export and import.
- Data that stays usable through every future update.
- Updates that are simple enough to use the app now, while it keeps changing: downloading a new `.deb` and running it, or better, pressing "Update" in the app.
- Encryption later, without having to start from scratch.

**What was found**

- A trial opened the current build in a desktop window with Electron 45, without changes. It was thrown away.  No tool has been chosen.
- Built-in updates for `.deb` files are described as a beta feature of electron-updater, and ask for the Linux password. AppImages can update without it, but on Ubuntu 24.04 they need an extra library and can run into its sandbox rules.
- What was suggested: a folder with ordinary files that the user chooses, saving after each change, dated copies in the same folder, and encryption as a second step. A forgotten passphrase would mean lost data. Nichelito has not answered yet.

**Still to ask:** which version of Linux Mint, and where the folder should be. A `YAGMI` folder in the home folder was suggested.

## Known, and not fixed yet

- **Dragging a habit to another area:** the groups shift during the drag, because empty ones appear. Held still for a moment, the habit can land one area lower than where it was aimed. It shows where it will land, and it was like this before.
- **Finished things on a persistent list** stay in it for good, so a shopping list only gets longer.

## Tried and changed

So that it isn't proposed again by accident:

- Emojis passed on from a vision or goal to what is linked to it. Only colour and area are.
- Emojis of the vision, goal or area on habit and task cards. Too busy.
- A second emoji picker next to the area in the habit form.
- "Go further" that made a second goal.
- The frog as a setting of a task. It belongs to the day.
- A menu editor in the middle of Settings. It has its own window.
- Drop-down lists that look like the browser's right-click menu.
- The name "Standing list". It is a persistent list.
- Showing the notes of items on the Notes page by default.

## The code, briefly

React and TypeScript, built with Vite. The data is in IndexedDB through Dexie. No server.

| Where | What |
|---|---|
| `src/logic/` | The rules, without any screen: dates, habits and momentum, goals and tasks, filters, backups and data upgrades. Its tests are next to it |
| `src/db.ts` | Everything that reads or writes the data. `watchData` gives it to the app, and reads only the tables that changed |
| `src/leave.ts`, `update.ts`, `Boundary.tsx` | Asking before unsaved words are lost, hearing about a new version, and keeping a mistake on one page from taking down the rest |
| `src/prefs.ts` | Settings of this device: theme, menu, saved views. Kept apart from the data |
| `src/App.tsx`, `app-context.ts` | Pages, open windows, and the actions every screen shares |
| `src/View.tsx`, `Windows.tsx`, `*Form.tsx` | The window to view an item, and the forms to edit one |
| `src/ListBar.tsx` | Filter, sort, group and views |
| `src/ui.tsx`, `press.ts`, `style.css` | Shared controls, clicking, holding and dragging, and the look |
| Other files in `src/` | One per page or part, named after it |
| `scripts/emoji.mjs` | Makes the emoji lists in `src/emoji/` |

The data is at version 5. Earlier versions were only used for trying things out and are not converted: the app starts empty instead, and says that such a backup is too old. From version 5 on, data is converted, never dropped. The next change to it needs an upgrade in `src/db.ts` and the same one in `parseBackup` (`src/logic/backup.ts`). The database itself counts separately and is at 6.

Every entry is checked when it is read (`readable` in `src/logic/backup.ts`). One that doesn't fit is left out, not deleted, and goes along separately in a backup. So when an entry gets a new field, change the check with it, or everything seems to be gone.

## Run, test, publish

```
npm install
npm run dev              # run it locally
npm test                 # the rules
npm run build            # what gets published
tests/browser/run.sh     # the whole app in Chrome, needs Python with Playwright
```

The browser tests build the version before, fill it with sample data, update it, and then use the app like a person would. They compare each step with `tests/browser/expected`, and fail if anything differs. A line that starts with `!!` is a step that failed. They always take place on December 31, 2026, whatever the day is.

After a change that is meant to work differently, run them with `YAGMI_TEST_RECORD=1` and read what changed in `expected`. The path to Chrome can be set with `CHROME`.

Every push to `main` runs all tests, and publishes the app only if they pass. That takes a few minutes.

## Always

- **Data that was entered must survive every update.** Test with the version before, with data in it.
- **The repository is public.** Nothing personal goes in: no dreams, names, notes, or data from a real backup.
- Tests pass before anything is pushed.
- Quotes in the app are real, and checked against their source.

## What we ran into

Facts that cost time once:

- On Linux, a right-click is reported when the button goes down. Letting go then closes a panel that just opened.
- On a phone, a panel opened during a long press closes when the finger lifts.
- Something that appears in a list during a drag moves what is under the mouse.
- An open window makes everything behind it unreachable, including messages with "Undo", and hides animations on the page.
- Two parts of the app using the same CSS class name changed each other's look, twice.
- Waiting for a timer inside a database transaction ends it early, without an error.
- Dexie's own promises don't reach the browser's event for unhandled errors, so a failed save was silent. `watchFailures` in `src/db.ts` listens to both.
- Rows inside a closed list still cost time. Thousands of finished tasks made the Tasks page take many seconds, so `Finished` in `src/ui.tsx` only makes them once it is open.
