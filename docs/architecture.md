# Architecture

## Components

- **Frontend:** React + TypeScript + Vite.
- **Backend:** ASP.NET Core Web API.
- **Data storage:** JSON files managed exclusively by the backend.
- **Source control and CI:** GitHub repository and GitHub Actions.
- **Runtime hosting:** a continuously running, centrally reachable backend host is required for multi-user access. GitHub Pages can publish the static frontend, but it does not run the ASP.NET Core API or provide a live shared JSON file service.

No PostgreSQL or Entity Framework Core database is part of the current design.

## Main domain entities

- **Master:** name, company, location, IP address, optional notes, active state.
- **Valve:** stable permanent identity and name; current optional observation.
- **ValvePosition:** one of 31 numbered positions on line A or B for a master.
- **ValveMovement:** append-only audit event recording installation, transfer, removal or observation changes.

## JSON storage

The backend is the only component allowed to read or write operational JSON files. The frontend must use the API and must never commit operational data to the public GitHub repository.

Initial data files:
- `masters.json`
- `valves.json`
- `history.json`

Writes must be serialized by the backend, validated, and persisted using a safe atomic-replacement strategy with backup/recovery handling. A single active backend instance is the initial deployment assumption. If multiple backend instances are introduced, the lock and file-write coordination must move to a shared atomic coordination mechanism.

## Audit approach

The current location is represented by the active assignment between a valve and a position. Every assignment change creates a movement event as part of the same serialized write operation. A movement stores snapshots of both previous and new master/line/position so history remains understandable if a master is later renamed or deactivated.

Valve observations are also historical data. Every install, transfer and removal event stores the observation text as it existed at that moment. When an observation is edited, the API creates an ObservationUpdated event containing both the previous and new observation. The event-specific Note field separately records the reason or context for the operation. Historical events must not be updated or deleted through normal application operations; corrections are represented by new events.

## Multi-user presence and write locking

### Presence

- Users must authenticate with individual accounts before being identified in the online-users view.
- The client sends a heartbeat periodically while its session is active.
- The backend records user identity, last-seen time and current activity (viewing or editing a Master).
- A user is considered online only while their heartbeat is within the configured timeout.
- Presence is informational and must never be treated as an authorization or lock by itself.

### Master-scoped exclusive editing lock

- Only one user may hold an editing lock for a given Master at a time.
- Different Masters may be edited simultaneously by different users.
- Users may continue viewing a Master while another user holds its editing lock.
- Before entering edit mode, the client requests a lock for the selected Master.
- The backend atomically grants the lock if it is free, or returns a conflict containing the current lock holder and expiry if already held.
- Every write that changes a Master, its positions, valves currently assigned to it, or their observations must validate that the caller owns the relevant Master lock.
- A transfer between two different Masters requires locks for both source and destination Masters. The backend must acquire them atomically in a deterministic order; if both cannot be acquired, no data is changed.
- A lock has a renewable lease. The client renews it while the user is actively editing. The backend automatically expires abandoned locks after the lease timeout.
- Saving, cancelling or leaving edit mode releases the lock. A lost connection stops renewals and the lock expires automatically.
- The backend, not the browser, is authoritative for lock ownership and expiry. All checks and writes must be performed server-side.
- The JSON write operation must be serialized and atomic so concurrent requests cannot overwrite one another.
- Lock events and failed conflict attempts should be logged for diagnostics. Audit history of valve operations remains append-only.

### Initial API surface for collaboration

- `POST /api/presence/heartbeat`
- `GET /api/presence`
- `POST /api/masters/{id}/lock`
- `POST /api/masters/{id}/lock/renew`
- `DELETE /api/masters/{id}/lock`
- `GET /api/masters/{id}/lock`

## History table presentation

The history screen displays exactly five columns: **Data**, **Master**, **Linha**, **Operação** and **Observação**. Each row represents one audit event. For installation and movement, Master and Linha identify the destination; for removal, they identify the location from which the valve was removed. The observation column displays the valve observation snapshot for that event.

## Initial API surface

- `GET/POST /api/masters`
- `GET /api/masters/{id}`
- `GET /api/masters/{id}/positions`
- `POST /api/valves`
- `POST /api/valves/{id}/move`
- `POST /api/valves/{id}/remove`
- `PUT /api/valves/{id}/observations`
- `GET /api/valves/{id}/history`
- `GET /api/history`

## Security and operations

Before production use, add authentication, role-based authorization, actor identity in audit events, HTTPS, scheduled backups of JSON files, backup restoration tests, and restricted access to the data directory. The public source repository must contain only code and synthetic example data, never real RNM operational data, credentials, IP inventories or valve history.
