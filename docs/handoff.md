# Handoff

Written on December 31, 2026, for whoever continues this project, human or AI. The code it describes is the first release with a Linux app, version 0.2.0.

Read this first, then [requirements.md](requirements.md), which holds the screens, the rules and the decisions. When something changes, update these two files, so that they stay true.

The previous AI wrote both the code and this document. Take what is said here about what the app must do as agreed with its owner. Take what is said about how it was built as a description, not as advice.

## The plan, in this order

The owner of the project, Nichelito, set this sequence. **The next step is step 4,** starting with what Nichelito says about the Linux app.

### 1. Full audit of the code: done

The structure is sound and can carry the plan. The weak spots were speed with years of data, and what happens when something goes wrong.

### 2. Decide what to do with the findings: done

Agreed and built: everything under the hood that changes no function and no layout, see "Faster and sturdier" below.

Agreed to leave as it is: the **Dashboard**. It repeats parts of Today, and Nichelito wants to keep it that way. Nothing gets removed from a page for the sake of tidiness.

Still wanted from that audit, in the browser version: settings that come along to a new device, a life statement in a backup that isn't lost when a name was typed first, and a way back to exactly what a backup holds. The Linux app solves all three in its own way, with vaults and dated copies. A list of what was recently deleted doesn't exist yet in either.

### 3. The Linux app: done

See "The Linux app" below.

### 4. Continue

Feedback, improvements, enhancements and new features. Named so far, in no fixed order:

- Better note taking: a simple formatting toolbar, `.md` files, several notes on one item
- Updates with one press. For now the Linux app says when there is a new version, and downloads it
- Notes as `.md` files in the vault, agreed to come with the better notes
- Encryption of the vault
- Timers, under Tools: countdown, stopwatch, intervals (Pomodoro, Tabata, box breathing, your own)
- Quick journal: rate the day, a note, three wins or lessons
- Achievements
- Later: Android, sync between devices (perhaps a hosted, encrypted one), then other users

## What exists

The app is live at https://nichelito.github.io/YAGMI/ and everything in "Version 1" of [requirements.md](requirements.md) is built. In the browser it keeps its data in the browser's own storage, with a backup file to save and load. The Linux app keeps it in a folder. The two don't share data, and Nichelito is fine with that until there is sync.

How it came to be:

| Release | What it brought |
|---|---|
| `f12368c` | Habits, tasks, momentum, activity, backup |
| `4b59e83` | Flexible habits, three levels, streaks, areas of life, the day's crescendo of sounds |
| `e5928e8` | Seven screens, amounts with units, progress bar, balance wheel, emoji search |
| `20a155d` | Visions, links between everything, Must and Nice-to, habits as lines, ranks and quotes, calendar, menu groups, light and dark theme |
| `577e708` | The frog, windows to view and edit, goal stages, notes, saved views, menu editor, new life areas |
| Faster and sturdier | No new functions. Fast with years of data, clear messages when something goes wrong, old conversions removed, full tests before publishing |
| Feedback, December 31 | Three open tasks per project card, right-click on the Dashboard, a title of its own and a pin for notes, a new frog sound, habit dragging that stays put |
| 0.2.0 | The Linux app |

### What was tested, and what wasn't

Tested in Chrome, on a computer and at phone size: every feature, both themes, working offline, moving a backup to another browser, updating from the version before with data in it, failed saves, unreadable entries, and five years of data on a slowed down computer.

Never tested: Firefox, Safari, a real phone and screen readers. Nobody has confirmed how the frog's croak sounds.

## What Nichelito said about the frog release

Everything was tried on December 31, 2026. Goals, views and the menu editor work as intended, and so does the phone order. Changed after it:

- The croak sounded wrong. It is now two plops and a happy run of notes. Four versions were sent to choose from (A to D, A is in the app). **Waiting for a letter.**
- Project cards show three open tasks: the soonest due first, then the most important. "2 more" opens the window with all of them, and what is finished rests there under Completed.
- Right-click edits on the Dashboard too.
- The first line of a note is its title, bold and with space below. Notes can be pinned from the list.

## The Linux app

Nichelito uses Linux Mint 22.3, Cinnamon, 64-bit, and asked for "an Obsidian vault": install it, then choose a folder or make a new one, anywhere. What it is for: certainty that the data is on their own drive, no daily export and import, and simple updates.

**How it works**

- The same screens as in the browser, in a window made with Electron. The lighter Tauri was not chosen: it depends on a part of the system that is known for blank windows on some graphics cards, and everything here is tested in Chrome.
- A vault is a folder. `desktop/vault.cjs` describes what is in it. The vault is what counts: the database in the window is only in memory, is filled from the vault at the start, and every change is written to the vault within half a second (`src/vault.ts`).
- Files are replaced completely or not at all. A damaged file is never overwritten: the vault doesn't open, and offers its dated copies.
- A dated copy is made before the first change of each day. Two weeks stay, and one for every month. Going back to one first keeps how it was.
- If another computer changes the same folder, for example through Syncthing, both are put together when the app saves or gets the focus. The latest edit of an entry wins. This was only tested with files, not with a real sync program.
- Pictures that are no longer used stay in the folder, because a dated copy may need them.
- The only thing it does online by itself is to ask GitHub for the latest version. Links that are pasted for a picture are fetched as in the browser.

**To publish a new version:** raise `version` in `package.json` and push. After all tests, GitHub makes the `.deb`, installs it, uses it, and puts it on the releases page with the text of `docs/release.md`. Installed apps then say that it is there.

**To test it:** `npx vite build --mode desktop`, then `xvfb-run node tests/desktop/run.mjs`. With the path of an installed program behind it, it tests that one. The vault alone is tested by `npm test`.

**When the data gets a new version:** `VERSION` in `desktop/vault.cjs` goes up along with the one in `src/logic/backup.ts` (a test compares them). A vault of the version before then has to be converted when it is opened, after a copy was made. That isn't written yet, because there has been no need.

**Not tested:** a real Linux Mint. It was tested on Ubuntu 24.04, which Mint 22 is built on, without a desktop around it.

## Known, and not fixed yet

- Nothing at the moment.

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
| `src/prefs.ts` | Theme, menu, saved views. In the browser they belong to the device, in the Linux app to the vault |
| `desktop/` | The window of the Linux app (`main.cjs`), what the screens may ask of the computer (`preload.cjs`) and the vault (`vault.cjs`) |
| `src/desktop.ts`, `vault.ts`, `VaultStart.tsx`, `VaultSettings.tsx` | The screens' side of it. They are left out of the browser build |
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
- Moving a habit to another group during a drag changes the heights. The next group then slid under a pointer that stood still, went back and forth, and could break the page. Every group now grows and shrinks by one line, and nothing changes while the pointer stands still.
