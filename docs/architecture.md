# Architecture — GitHub-only decision

## Deployment and repository separation

- **Public code:** `ezequielplay13/RNM-Valve-Manager`, React + TypeScript + Vite, published by GitHub Actions to GitHub Pages.
- **Private operational data (planned):** `ezequielplay13/RNM-Valve-Manager-Data`. Never publish this repository through Pages or include its operational files in the frontend build.
- **No external runtime or database.** Existing ASP.NET scaffolding is legacy and is not deployed; production design does not use ASP.NET or PostgreSQL.
- The currently published application is a localStorage demonstration with fictional data, not a shared application.

The static interface may be public, but operational data must only be fetched after a successful authenticated and authorized GitHub API request. GitHub Pages does not run an application backend.

## Authentication and permissions — production gate

Each user must have their own GitHub account and be authorized as a collaborator of the private data repository. The owner controls invitations and revocation. A personal-account private repository grants collaborators read/write access; a separate read-only role would require a different repository ownership/permissions design.

Validate an individual GitHub API authentication flow before implementing or enabling operational mode. A GitHub web session by itself does not authorize requests from Pages. Prefer appropriately scoped, short-lived, per-user credentials; validate support for personal-repository collaborators and avoid broad classic PAT scopes. No embedded client secrets, shared tokens, credentials committed to Git, credential storage in localStorage, or copy of operational data in the public repo. Keep any browser session credential only in memory and handle expiry/revocation. If suitable authentication cannot be established under the GitHub-only constraint, keep the deployment in demo mode and revisit the trade-off rather than weakening security.

References:
- https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository
- https://docs.github.com/en/rest/repos/contents

## Domain model

- **Master:** permanent ID, name, location, IP, two lines, active state.
- **Valve:** permanent ID independent of name or position, current name and optional observation.
- **Position:** unique address 1A–31A or 1B–31B within a Master.
- **History event:** immutable-by-application event ID, date/time, valve ID, valve name snapshot, actor, operation, previous and new location snapshots, and observation snapshots.

## Shared JSON persistence (proposed)

Use one canonical `data/state.json` in the private repository initially, containing schema version, masters, valves, assignments, history and active edit leases. A single atomic versioned commit keeps current data and audit events together, including transfers. The code repository contains only synthetic fixtures or empty schema examples.

Fetch the latest JSON and blob SHA through the authenticated GitHub Contents API. Before each mutation, validate business invariants and required leases; append the corresponding history event and submit the entire updated state with the expected SHA. Never perform a blind overwrite. On version conflict, reload and validate again; retry a compatible operation only against the fresh state. Do not silently overwrite another user's data. Add size/rate monitoring before growth demands another design.

## Audit history

Every installation, move, removal, rename or observation edit appends a historical event in the same commit as the state change. Preserve permanent valve identifiers, old/new locations (including address), and old/new observation values. History keeps prior observations even if the current note is changed or cleared. Display exactly five columns: **Data**, **Master**, **Linha**, **Operação**, **Observação**. Internal metadata may support filtering and auditing without adding visible columns. Location shown is the destination for installs/moves, origin for removals.

Normal application operations never edit or delete historical events; corrections append events. Git commits provide version history and recovery, but direct collaborators with write access may bypass application rules. This is not a tamper-proof audit system.

## Collaboration

One editor per Master in cooperating application clients; different Masters may be edited concurrently. Movement between Masters requires acquisition of both leases in one version-checked state update. Presence is advisory, not authentication. See [concurrency and presence](concurrency-and-presence.md).

## Production acceptance criteria

- Private repository created and verified; no real data in public code or Pages.
- Authorized users can access shared data; an unauthorized account cannot read or write it; revocation works.
- Two authorized users test same-Master and different-Master edits, cross-Master transfers, stale versions, connection failure, and abandoned leases.
- All successful valve mutations preserve prior notes and locations; history survives reopening elsewhere and is recoverable from Git history.
- Users understand the cooperative-lock and audit limitations; recovery procedures are tested.

UI development can proceed independently using fictional data. Operational mode remains disabled until these checks pass.
