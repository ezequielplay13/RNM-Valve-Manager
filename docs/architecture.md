# Architecture

## Components
- React + TypeScript + Vite frontend.
- ASP.NET Core Web API backend.
- Entity Framework Core persistence.
- PostgreSQL relational database.

## Main domain entities
- **Master**: name, company, location, IP address, optional notes, active state.
- **Valve**: stable permanent identity and name; current optional observation.
- **ValvePosition**: one of 31 numbered positions on line A or B for a master.
- **ValveMovement**: append-only audit event recording installation, transfer, removal or observation changes.

## Audit approach
The current location is represented by the active assignment between a valve and a position. Every assignment change creates a movement event in the same database transaction. A movement stores snapshots of both previous and new master/line/position so history remains understandable if a master is later renamed or deactivated.

Valve observations are also historical data. Every install, transfer and removal event stores the observation text as it existed at that moment. When an observation is edited, the API creates an ObservationUpdated event containing both the previous and new observation. The event-specific Note field separately records the reason or context for the operation. Historical events must not be updated or deleted through normal application operations; corrections are represented by new events.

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
Before production use, add authentication, role-based authorization, actor identity in audit events, database backups, HTTPS, migration deployment and restricted database permissions. Public source code does not mean the operational database or credentials should be public.
