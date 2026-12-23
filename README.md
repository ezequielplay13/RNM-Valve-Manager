# RNM Valve Manager

Web application for managing AS-i masters, their 62 positions (31 on line A and 31 on line B), valves and valve-location history.

## Current published demo

The React + TypeScript frontend is published with GitHub Pages:

https://ezequielplay13.github.io/RNM-Valve-Manager/

Current demo capabilities:
- Create and edit Masters.
- View each Master's two AS-i lines and 62 positions.
- Register, edit, transfer and remove valves.
- Search Masters and registered valves.
- Review the five-column history (Data, Master, Linha, Operação, Observação), including a per-valve history filter.
- Store demo data in the current browser using localStorage.

**Important:** localStorage is browser- and device-specific. Data entered in one browser is not shared with other users or computers. Do not enter real RNM operational data in this public demo.

## Repository layout

- `frontend/`: React + TypeScript + Vite static application.
- `backend/`: ASP.NET Core API foundation, not currently deployed or connected to the Pages demo.
- `docs/`: architecture, data model and collaboration decisions.

## Development

Requirements: Node.js 20+ and npm.

```bash
cd frontend
npm install
npm run dev
```

Build:

```bash
npm run build
```

## Publishing

A GitHub Actions workflow builds `frontend/` and deploys `frontend/dist` to GitHub Pages whenever frontend code changes on `main`.

## Multi-user roadmap

The published static site is currently a demonstration. Shared persistence, individual authentication, online presence and server-enforced Master-scoped editing locks require a central backend and protected shared storage. GitHub Pages alone cannot provide these capabilities.

The intended collaboration rule is one editor per Master at a time; different Masters may be edited concurrently. Transfers between Masters must acquire both Master locks atomically.

## Data protection

This repository is public. Never commit real RNM Master IP addresses, valve locations, operational observations, user credentials or operational history. Keep real operational data in protected server-side storage once the shared backend is deployed.
