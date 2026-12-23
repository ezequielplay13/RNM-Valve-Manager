# Architecture

## Components
- React + TypeScript + Vite frontend.
- ASP.NET Core Web API backend.
- Entity Framework Core persistence.
- PostgreSQL relational database.

## Main domain entities
- **Master**: name, company, location, IP address, optional notes, active state.
- **Valve**: stable identity and name; optional descriptive note.
- **ValvePosition**: one of 31 numbered positions on line A or B for a master.
- **ValveMovement**: append-only audit event recording installation, transfer or removal.

## Audit approach
The current location is represented by the active assignment between a valve and a position. Every assignment change must create a movement event in the same database transaction. A movement stores snapshots of both previous and new master/line/position so history remains understandable if a master is later renamed or deactivated.

History must not be updated or deleted by normal application operations. Corrections are represented by a new event.

## Initial API surface (planned)
- `GET/POST /api/masters`
- `GET /api/masters/{id}`
- `GET /api/masters/{id}/positions`
- `GET/POST /api/valves`
- `POST /api/valves/{id}/move`
- `POST /api/valves/{id}/remove`
- `GET /api/valves/{id}/history`
- `GET /api/history`

## Security and operations
Before production use, add authentication, role-based authorization, actor identity in audit events, database backups, HTTPS, migration deployment and restricted database permissions. Public source code does not mean the operational database or credentials should be public.
