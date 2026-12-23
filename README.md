# RNM Valve Manager

Web application for managing AS-i Masters, lines and positions (1A–31A and 1B–31B per Master), valves and valve-location history.

## Published demo

https://ezequielplay13.github.io/RNM-Valve-Manager/

Current demo capabilities:
- Create and edit Masters.
- View each Master's two AS-i lines and 62 positions.
- Register, edit, transfer and remove valves.
- Search Masters and registered valves.
- Review the five-column history (Data, Master, Linha, Operação, Observação), including a per-valve history filter.
- Store demo data in the current browser using localStorage.

**This is a demo, not shared production storage.** Do not enter real RNM operational data in the public demo. Local data stays in the current browser and is not synchronized between users.

## Architecture decision: one public GitHub repository

- This public repository contains the application code and the shared JSON file at `data/state.json`.
- GitHub Pages serves the static frontend; GitHub Actions builds/deploys it.
- Public visitors may read the shared JSON without a GitHub account. Writing requires an individually authenticated GitHub user with repository write access.
- The owner manages collaborators through GitHub repository settings.
- No separate data repository, external hosting, ASP.NET runtime or PostgreSQL is planned. The existing `backend/` source is legacy scaffolding, not part of the deployed architecture.

**All committed data and its Git history are public.** Store only information approved for public disclosure; never commit secrets, credentials or sensitive infrastructure details. The initial shared state is empty. The frontend storage integration must be validated before replacing demo mode.

See [architecture](docs/architecture.md) and [concurrency and presence](docs/concurrency-and-presence.md) for the design and its limits.

## Development

Requirements: Node.js 20+ and npm.

```bash
cd frontend
npm install
npm run dev
npm run build
```

GitHub Actions publishes the compiled static app to Pages when frontend code changes on main.

## Next steps

1. Initialize the public shared JSON and prepare the GitHub storage adapter.
2. Develop the visual interface and integrate public reading and individually authenticated editing.
3. Validate permissions, conflicting writes, Master-scoped cooperative locks, and observation history with two users before operational use.

The GitHub-only design can prevent accidental overwrites in cooperating clients using file-version checks. It does not provide server-enforced application locks or tamper-proof history against a collaborator with direct repository write access.
