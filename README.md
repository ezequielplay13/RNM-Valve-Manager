# RNM Valve Manager

Web application for managing RNM AS-i masters, valve positions and a permanent valve-location history.

## Initial scope
- Register AS-i masters with name, company, location, IP address and optional notes.
- Each master has two AS-i lines (A and B), with positions 1 through 31 on each line (62 positions total).
- Register a valve at a position with a name and optional note.
- Move or remove valves without deleting historical records.
- Record every location change as an append-only movement event, including timestamp, previous and new location, note and actor where available.

## Architecture
- `frontend/`: React + TypeScript + Vite.
- `backend/`: ASP.NET Core Web API + Entity Framework Core.
- PostgreSQL as the production database.

## Prerequisites
- .NET 8 SDK
- Node.js LTS and npm
- PostgreSQL 15+

## Planned startup
Backend:
```bash
cd backend
dotnet restore
dotnet run
```

Frontend:
```bash
cd frontend
npm install
npm run dev
```

Set the database connection with `ConnectionStrings__DefaultConnection`. Never commit credentials.

## Data integrity
1. A position is uniquely identified by master, line and position number.
2. A position can contain at most one current valve.
3. A valve can have at most one current location.
4. Moving a valve creates a new history event; it never overwrites or deletes earlier events.
5. Removing a valve closes its current assignment but retains the valve and all history.
6. History is append-only through normal application operations.

## Status
Repository foundation initialized. First milestone: master/position/valve management and auditable movement history.