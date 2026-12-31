# YAGMI

Read [docs/handoff.md](docs/handoff.md) first: what exists, the plan and its next step. Then [docs/requirements.md](docs/requirements.md): the screens, the rules and the decisions.

- Data that was entered must survive every update.
- This repository is public. Nothing personal goes in.
- Every push to `main` publishes the app, once all tests pass. Run `npm test`, `npm run build` and `tests/browser/run.sh` before pushing.
- The Linux app comes from the same code. After a change to `desktop/` or to saving, also run the desktop tests, see the handoff. It is published when `version` in `package.json` goes up.
- Keep both documents true when something changes.
