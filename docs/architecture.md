# Architecture — GitHub-only decision

## Deployment: one public repository

- **Code and shared data:** `ezequielplay13/RNM-Valve-Manager`, React + TypeScript + Vite, published by GitHub Actions to GitHub Pages.
- **Shared data:** `data/state.json` in the same public repository. No separate private repository.
- **No external runtime or database.** Existing ASP.NET scaffolding is legacy and is not deployed; production design does not use ASP.NET or PostgreSQL.
- The frontend now reads and writes the shared JSON; browser demonstration data is not automatically migrated.

The shared JSON and its Git history are publicly readable without authentication. The owner has chosen public visibility; store only data approved for public disclosure, including any IP addresses, observations or locations. Never commit credentials, secrets or sensitive infrastructure details. GitHub Pages does not run an application backend.

## Authentication and permissions

Visitors require no authentication to consult public data. Editors must have their own GitHub account and repository write access. The owner controls invitations and revocation via GitHub Settings > Collaborators.

Individual GitHub tokens are verified against the account and repository permissions. Validate an individual GitHub API authentication flow with a second authorized account before entering operational data. Signing in to GitHub in another tab does not automatically authenticate API requests from Pages. Prefer appropriately scoped, short-lived, per-user credentials; validate token support for personal-repository collaborators and avoid broad classic PAT scopes. No embedded client secrets, shared tokens, credentials committed to Git, or credential storage in localStorage. Keep any browser session credential only in memory and handle expiry/revocation. If suitable authentication cannot be established, do not use that account for editing. On a personal repository, the owner has admin access and collaborators have write access.

References:
- https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository
- https://docs.github.com/en/rest/repos/contents

## Domain model

- **Master:** permanent ID, name, location, IP, two lines, active state.
- **Valve:** permanent ID independent of name or position, current name and optional observation.
- **Position:** unique address 1A–31A or 1B–31B within a Master.
- **History event:** immutable-by-application event ID, date/time, valve ID, valve name snapshot, actor, operation, previous and new location snapshots, and observation snapshots.

## Shared JSON persistence

Use one canonical `data/state.json` in this public repository, containing schema version, companies, masters, valves, assignments, history and active edit leases. A single atomic versioned commit keeps current data and audit events together, including transfers. The initial state is empty. The schema contains only information approved for public disclosure.

Anonymous reads poll the raw public JSON approximately every 45 seconds (subject to network/CDN cache). Authenticated clients poll the GitHub Contents API every 20 seconds and read the latest JSON and blob SHA again before every write. Writes require an authorized individual's credential. Before each mutation, validate business invariants and required leases; append the corresponding history event and submit the entire updated state with the expected SHA. Never perform a blind overwrite. On version conflict, reload and validate again; retry a compatible operation only against the fresh state. Do not silently overwrite another user's data. Add size/rate monitoring before growth demands another design.

## Audit history

Every installation, move, removal, rename or observation edit appends a historical event in the same commit as the state change. Preserve permanent valve identifiers, old/new locations (including address), and old/new observation values. History keeps prior observations even if the current note is changed or cleared. Display exactly five columns: **Data**, **Master**, **Linha**, **Operação**, **Observação**. Internal metadata may support filtering and auditing without adding visible columns. Location shown is the destination for installs/moves, origin for removals.

Normal application operations never edit or delete historical events; corrections append events. Git commits provide version history and recovery, but direct collaborators with write access may bypass application rules. This is not a tamper-proof audit system.

## Collaboration

One editor per Master in cooperating application clients; different Masters may be edited concurrently. Movement between Masters requires ownership of the source lease and atomic acquisition/check of the destination lease in the same version-checked write as the transfer. Both are released in that transaction. Presence is advisory, not authentication. See [concurrency and presence](concurrency-and-presence.md).

## Production acceptance criteria

- Public repository and empty initial JSON verified; no secrets or unapproved data in code, JSON, Git history or Pages.
- Anonymous visitors can read shared data; only authorized authenticated editors can write; revocation removes write access.
- Two authorized users test same-Master and different-Master edits, cross-Master transfers, stale versions, connection failure, and abandoned leases.
- All successful valve mutations preserve prior notes and locations; history survives reopening elsewhere and is recoverable from Git history.
- Users understand the cooperative-lock and audit limitations; recovery procedures are tested.

Automated domain/transport tests cover simulated conflicts and access rules. Live two-account acceptance and recovery testing remains required before using this for operational records.

