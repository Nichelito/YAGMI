# YAGMI

Not another todo / habit tracker.

**Open the app: https://nichelito.github.io/YAGMI/**

**Install it on Linux Mint or Ubuntu: https://github.com/Nichelito/YAGMI/releases/latest**

YAGMI connects your dreams to your goals, projects, tasks and habits, and turns them into progress you can see and hear. It works offline. In the browser, everything you enter stays in that browser. The Linux app keeps it in a folder that you choose.

What we are building is in [docs/requirements.md](docs/requirements.md). Where it stands and what comes next is in [docs/handoff.md](docs/handoff.md).

## Work on the code

You need Node.js 22 or later.

```
npm install
npm run dev     # run it locally
npm test        # check the rules
npm run build   # make the version that gets published
tests/browser/run.sh   # use the whole app in Chrome, needs Python with Playwright
npm run desktop   # run the Linux app
npm run deb       # make its installer, in release/
```

Every push to `main` is tested, then published to the link above.

## License

[AGPL-3.0](LICENSE). Versions published before December 31, 2026 were released under GPL-3.0.
