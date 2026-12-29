# programboard

A program board that runs in the browser over one invented program: tasks, dependencies and the tasks that decide the finish date. Today it shows one page: the program's 60 tasks in a table, with workstream, owner, status and three-point estimates in whole working days, after the plan has been checked for dependency cycles, tasks without an owner and tasks that do not lead to the finish. The program comes from a seeded generator in the repository and is the same on every machine. It was not checked with a screen reader or in browsers other than Chromium. All names and data are invented, and it is not a program run at a company.

Live: https://wolfwdavid.github.io/programboard/

## Run it

Needs Node 24 and pnpm.

```bash
pnpm install
pnpm dev
pnpm lint
pnpm check
pnpm test
pnpm test:e2e   # set E2E_PORT if port 4173 is taken
```

`pnpm test` runs the unit tests. `pnpm test:e2e` builds the site with the production base path and runs the browser test against a preview of that build, in Chromium. The first time, install the browser with `pnpm exec playwright install chromium`.

## Build

A hand-run base-path build in Git Bash on Windows: `MSYS_NO_PATHCONV=1 BASE_PATH=/programboard pnpm build`

## License

MIT. See `LICENSE`.
