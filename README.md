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

## Architecture decision: GitHub only

- This public repository contains application code and fictional demo data only.
- GitHub Pages serves the static frontend; GitHub Actions builds/deploys it.
- A separate private repository, `ezequielplay13/RNM-Valve-Manager-Data`, is planned for operational JSON. Its creation/access and authenticated integration are pending.
- Only GitHub accounts authorized on the private repository may access operational data; the owner manages collaborators in GitHub.
- No external hosting, ASP.NET runtime or PostgreSQL is planned. The existing `backend/` source is legacy scaffolding, not part of the deployed architecture.

The public page itself is accessible without authentication; operational data MUST remain inaccessible until an individual user is authenticated and authorized. The browser must never contain a shared credential or embedded secret. A suitable GitHub authentication mechanism must be validated with a second authorized account before connecting real data; signing into GitHub in another tab alone does not authenticate the REST API.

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

1. Create the private data repository and confirm visibility and access.
2. Develop the visual interface and valve-management functionality with fictional data.
3. Validate individual GitHub authentication, permissions, shared JSON, conflicting writes, Master-scoped cooperative locks, and observation history with two users before operational use.

The GitHub-only design can prevent accidental overwrites in cooperating clients using file-version checks. It does not provide server-enforced application locks or tamper-proof history against a collaborator with direct repository write access.
