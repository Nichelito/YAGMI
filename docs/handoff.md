# Handoff

Written on January 2, 2027, for whoever continues this project, human or AI. The code it describes is version 0.5.0.

Read this first, then [requirements.md](requirements.md), which holds the screens, the rules and the decisions. When something changes, update these two files, so that they stay true.

The previous AI wrote both the code and this document. Take what is said here about what the app must do as agreed with its owner. Take what is said about how it was built as a description, not as advice.

## The plan, in this order

The owner of the project, Nichelito, set this sequence on January 2, 2027. The timers, the routines and holiday mode are built since 0.5.0, together with pending tasks, which were added to the plan that day. **First hear what Nichelito says about 0.5.0. After that, the next step is Achievements.** None of what follows has been discussed in detail: ask first, build after the green light.

1. **Achievements**
2. **Exercise:** plan and record workouts, with sets, repetitions and weights.
3. **Encryption** of the vault
4. **Android, then sync** between devices (perhaps a hosted, encrypted one), then other users

Still wanted for the browser version, from an early audit: settings that come along to a new device, a life statement in a backup that isn't lost when a name was typed first, and a way back to exactly what a backup holds. The Linux app solves all three with vaults and dated copies.

Agreed to leave as it is: the **Dashboard**. It repeats parts of Today, and Nichelito wants to keep it that way. Nothing gets removed from a page for the sake of tidiness.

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
| 0.3.0 | The journal with templates, the Day Score, notes with formatting, an archive and a trash, several notes on one item, sounds in three levels, changing examples, red delete buttons, updates with one press |
| 0.3.1 | Says once that the app was updated. Made to try the update with one press from 0.3.0 |
| 0.4.0 | After Nichelito tried 0.3.1 and confirmed everything, one-press update and sounds included: archive and trash for journal entries, colours in the list, signs on hover, types that can be duplicated, hidden, deleted and dragged, a red * on mandatory fields, warnings before anything is gone for good |
| 0.4.1 | Every field with a limit counts down what is left to write |
| 0.5.0 | Timers, routines and logs, pending tasks, holiday mode |

### What was tested, and what wasn't

Tested in Chrome, on a computer and at phone size: every feature, both themes, working offline, moving a backup to another browser, updating from the version before with data in it, failed saves, unreadable entries, and five years of data on a slowed down computer.

Never tested: Firefox, Safari, a real phone and screen readers. No sound was ever heard by the AI that made it: the tests only count the notes that are played. Nichelito confirmed those of the app on a real Linux Mint, and chose the first eight sounds of the timers from samples. The other twelve were in the samples too, and all were to be included.

## What Nichelito said about the frog release

Everything was tried on December 31, 2026. Goals, views and the menu editor work as intended, and so does the phone order. Changed after it:

- The croak sounded wrong. It is now two plops and a happy run of notes. Nichelito chose it out of four.
- Project cards show three open tasks: the soonest due first, then the most important. "2 more" opens the window with all of them, and what is finished rests there under Completed.
- Right-click edits on the Dashboard too.
- The first line of a note is its title, bold and with space below. Notes can be pinned from the list.

## The journal and the notes

What was agreed for 0.3.0, and the reasons.

- **The journal is not part of Notes.** It has its own page under Tools. Its entries sort by the day they are about, never by when they were written or changed.
- **The texts of the templates are Nichelito's, word for word** (Wins, 3-FR, Dream, Free, SCAN and SCIS). That was called extremely important, so they only change when Nichelito asks. Only the texts of Day Score, Gratitude and Analog were written by the AI. They are all in `src/logic/journal.ts`.
- **An entry keeps its own copy of the questions.** Changing a template changes later entries only. The emoji and the colour always follow the template.
- **Day Score, Wins, Gratitude and Analog can be hidden, never deleted,** because other parts of the app build on them. Only their emoji and colour change. They always sit above the line in the list of types. Every other type, also those that came with the app, can be hidden or deleted for good, after a warning.
- **Hiding a type only takes it off that list.** Whether Today asks for Day Score, Wins and Gratitude is set in Settings. Nichelito decided against linking the two.
- **The emojis of the Day Score are only on Today.** Everywhere else it is a number. In the list and on the Dashboard they were clutter.
- **Archived entries still count** in the squares, the quotes and the Dashboard. Entries in the trash count nowhere.
- A new entry can be written for a day whose entry is in the trash. Its id then gets an addition, and the old one can't be restored until the new one is gone. So look for an entry with `entryFor`, not by its id.
- The order of the types is a setting (`types` in `src/prefs.ts`), like the menu.
- Everything is saved while it is written. Without one word and without pressing Complete, an entry isn't kept. Analog can be completed empty: it only says that something was written on paper.
- Starter sentences such as "I am so proud of myself today because I…" are part of the instructions. Filling them in beforehand was considered and dropped.
- Wins and Gratitude have at most 140 characters for each field, because they come back as quotes.
- **Notes are for life, not for pairing with Obsidian.** In the Linux app, notes and journal are also written as `.md` files in the vault. That goes one way only: the app never reads them back. A file that was changed elsewhere isn't overwritten, it is set aside under another name.
- A note's formatting is stored as Markdown in its text. The first line is the title.
- A deleted habit stays in the history, so its notes go to the archive. Notes on other deleted things go to the trash.
- **Moving to the trash never asks, deleting for good always does** (`sure` in `src/app-context.ts`).

## Timers, pending tasks and holiday mode

What was agreed for 0.5.0 is in [requirements.md](requirements.md). The reasons, and what was considered and dropped:

- **Time tracking is not a mode,** and routines and sequences are the same thing. So there are three kinds of clock and the logs.
- **One clock at a time was Nichelito's choice,** against the suggestion of one of each kind. The message that blocks has only OK, on purpose: no shortcut to finish the other one.
- **"Keep it without a link" was dropped** as useless. Only a Pomodoro can be saved that way, and even that is asked, because a timer can run out without any work being done.
- **Breaks count as time.** They are a part of the work, as in Tabata.
- **Skipped time doesn't count.** It was considered for writing down what was done outside of the app. A log by hand is the way for that, also for Pomodoro rounds and earlier days.
- **Deleting, changing or adding a log by hand always says what it does to a habit or goal,** with a way to touch only the log. A log remembers what it added (`amount` of each link), so exactly that is taken off again.
- **Finished things are not offered** when linking.
- **Overdue stays overdue,** in holiday mode and after having been pending. Nichelito: that is what it is.
- **Holiday mode has no dates and can't be backdated.** It is a switch. The day it is switched on and the day it is switched off are both free.
- Journal entries as steps of a routine were offered and dropped.

**How the clock works:** one record with the id `now` in the table `clock`. Nothing in it ticks. `upTo` in `src/logic/clock.ts` works out from the time of day where it is, so closing the app, sleeping or a slow tab change nothing. `ClockHost.tsx` is on every page: it listens to the beat of `tick.ts`, writes down when a step is over, rings, and opens the question at the end. A worker gives the beat, because browsers slow down the timers of pages in the background.

**How a log changes things:** `difference` in `src/logic/timelogs.ts` compares two versions of a log and gives what has to be added where. Goals hold where they stand on a day, not what was added, so later days are raised along with it (`goalAfter`).

**Pending** is a field of the task. Whether it counts is always asked through `resting`, which also looks at its project. When what it waits for is finished, `settleWaiting` opens it, and remembers what it was, so that unticking that on the same day lets it wait again.

**Holiday mode** is known everywhere through `isHoliday` in `src/logic/holiday.ts`, like the first day of the week. It is set when the data is put together in `src/db.ts`. Anything that keeps a result about days has to look at `holidays()` too.

**Own sounds** are like pictures: a table of their own that is only read when needed, and ordinary files in the folder `sounds` of a vault, so the dated copies stay small. `ringtone.ts` makes them: one channel, Opus in an Ogg file, or a larger WAV where the browser can't do that.

**What it can't do:** ring while the app is closed, or reliably while a phone is locked. The Android app should solve that. Two tabs of the browser version both ring. A project that is pending shows its reminder on the Dashboard, because projects are never on Today.

**Never tested:** the message outside of the window in the Linux app, whether a phone keeps its screen on, and how all of it sounds.

## The Linux app

Nichelito uses Linux Mint 22.3, Cinnamon, 64-bit, and asked for "an Obsidian vault": install it, then choose a folder or make a new one, anywhere. What it is for: certainty that the data is on their own drive, no daily export and import, and simple updates.

**How it works**

- The same screens as in the browser, in a window made with Electron. The lighter Tauri was not chosen: it depends on a part of the system that is known for blank windows on some graphics cards, and everything here is tested in Chrome.
- A vault is a folder. `desktop/vault.cjs` describes what is in it. The vault is what counts: the database in the window is only in memory, is filled from the vault at the start, and every change is written to the vault within half a second (`src/vault.ts`).
- Files are replaced completely or not at all. A damaged file is never overwritten: the vault doesn't open, and offers its dated copies.
- A dated copy is made before the first change of each day. Two weeks stay, and one for every month. Going back to one first keeps how it was.
- If another computer changes the same folder, for example through Syncthing, both are put together when the app saves or gets the focus. The latest edit of an entry wins. This was only tested with files, not with a real sync program.
- Pictures that are no longer used stay in the folder, because a dated copy may need them.
- **Updating:** the app downloads the `.deb`, compares it with the checksum GitHub gives for it, and has the system install it (`pkexec apt-get`), which asks for the password. Then it saves everything and starts again. If any of that isn't possible, the browser downloads the file as before. Nichelito confirmed it on Linux Mint, from 0.3.0 to 0.3.1.
- The only thing it does online by itself is to ask GitHub for the latest version. Links that are pasted for a picture are fetched as in the browser.

**To publish a new version:** raise `version` in `package.json` and push. After all tests, GitHub makes the `.deb`, installs it, uses it, and puts it on the releases page with the text of `docs/release.md`. Installed apps then say that it is there.

**To test it:** `npx vite build --mode desktop`, then `xvfb-run node tests/desktop/run.mjs`. With the path of an installed program behind it, it tests that one. The vault alone is tested by `npm test`.

**When the data gets a new version:** `VERSION` in `desktop/vault.cjs` goes up along with the one in `src/logic/backup.ts`, and `upgrade` in both files gets the same new step. Tests compare the two. An older vault is converted when it is opened, after a copy named "before version …" was made.

**Tested** automatically on Ubuntu 24.04, which Mint 22 is built on, without a desktop around it. Nichelito uses it on a real Linux Mint.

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
- "X done, Y to go" as the title of Today. It is a greeting now.
- One switch for sounds. There are three levels.
- Archive and trash inside the filter of Notes. They are places, so they sit below the search.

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
| `src/logic/journal.ts`, `Journal.tsx`, `JournalWindows.tsx` | Templates and their texts, the page, and every window of the journal |
| `src/Writing.tsx`, `NotePop.tsx`, `Notes.tsx` | The editor (Tiptap, only loaded when something is written), notes on an item, and the page |
| `src/logic/clock.ts`, `routines.ts`, `timelogs.ts`, `holiday.ts` | The rules of the clock, of routines, of logs and of holiday mode. Pending is in `plan.ts` |
| `src/Timers.tsx`, `ClockWindows.tsx`, `ClockHost.tsx` | The page, every window of the timers, and what keeps the clock going on all pages |
| `src/LogParts.tsx`, `LinkPick.tsx`, `TimeSpent.tsx`, `Pending.tsx` | What a log adds and the questions about it, choosing what to link, the graph on an item, and waiting |
| `src/sounds.ts`, `SoundPick.tsx`, `ringtone.ts`, `tick.ts` | The 20 sounds and the ringing, choosing one, making one of a file, and the beat |
| `src/feedback.ts` | All sounds and celebrations. `listenForTaps` gives every button its quiet sound |
| `src/examples.ts`, `greetings.ts` | The examples in name fields, and the sentences on top of Today |
| `src/ui.tsx`, `press.ts`, `style.css` | Shared controls, clicking, holding and dragging, and the look |
| Other files in `src/` | One per page or part, named after it |
| `scripts/emoji.mjs` | Makes the emoji lists in `src/emoji/` |

The data is at version 8. Versions before 5 were only used for trying things out and are not converted: the app starts empty instead, and says that such a backup is too old. From version 5 on, data is converted, never dropped. A change to it needs an upgrade in `src/db.ts`, and the same one in `upgrade` in `src/logic/backup.ts` and in `desktop/vault.cjs`. The browser's database itself counts separately and is at 9.

Every entry is checked when it is read (`readable` in `src/logic/backup.ts`). One that doesn't fit is left out, not deleted, and goes along separately in a backup. So when an entry gets a new field, change the check with it, or everything seems to be gone.

## Run, test, publish

```
npm install
npm run dev              # run it locally
npm test                 # the rules
npm run build            # what gets published
tests/browser/run.sh     # the whole app in Chrome, needs Python with Playwright
```

The browser tests build the version before, fill it with sample data, update it, and then use the app like a person would. They compare each step with `tests/browser/expected`, and fail if anything differs. A line that starts with `!!` is a step that failed. They always take place on December 31, 2026, whatever the day is. `YAGMI_TEST_ONLY=timers` runs only one of them.

After a change that is meant to work differently, run them with `YAGMI_TEST_RECORD=1` and read what changed in `expected`. The path to Chrome can be set with `CHROME`.

Every push to `main` runs all tests, and publishes the app only if they pass. That takes a few minutes.

## Always

- **Data that was entered must survive every update.** Test with the version before, with data in it.
- **The repository is public.** Nothing personal goes in: no dreams, names, notes, or data from a real backup.
- **The repository has to stay public** for now. The browser version is published from it, which GitHub only does for free from public ones, and the Linux app looks there for updates without an account. Making it private would stop both.
- **A new field with a limit** is a `LineField` or a `TextField` from `src/ui.tsx`. They bring the counter along.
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
- The message that answers a question to the Linux window and the messages it sends by itself can arrive in any order. A late "Checking…" covered the result of an update.
- A window that opens right after something was saved may not see it yet, because the data comes in a moment later. The Day Score was empty that way. Pass along what was just saved.
- Moving an element to another place in the page closes a panel that is inside of it. A panel that can move its own row needs `apart` (`PopButton`).
- A button that was clicked keeps the focus, and then gets the Enter and the space bar that were meant for the page. See `elsewhere` in `Timers.tsx`.
- A test of the Linux app looked for a copy of "January 2" and failed on the next January 2. Tests need the year.
- The editor's own `focus()` waits for the next frame, and fast typing then lands in the field before. `editor.view.focus()` is immediate.
