# programboard

A program board that runs in the browser over one invented program: tasks, dependencies and the tasks that decide the finish date. Today it has four pages. The plan page checks the plan for dependency cycles, tasks without an owner and tasks that do not lead to the finish, then lists the program's 60 tasks with workstream, owner, status, three-point estimates in whole working days, earliest start, earliest finish and slack, and names the tasks on the critical path; the table sorts and filters from the keyboard. The dependencies page draws the dependency graph as a diagram laid out by the repository's own code, with the critical path marked by line thickness and dash, and gives the same links as a table. The forecast page gives the 50th and 80th percentile completion from a seeded Monte Carlo over the three-point estimates beside the naive date, which is the schedule with every task at its likely estimate, and counts how often each task is on the critical path. The calibration page shows how often that kind of forecast held on 400 simulated programs whose real duration is known, including where it falls short. The program comes from a seeded generator in the repository and is the same on every machine. It was not checked with a screen reader or in browsers other than Chromium. All names and data are invented, and it is not a program run at a company.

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
