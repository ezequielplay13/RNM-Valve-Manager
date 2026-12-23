# Canonical shared data model — schema version 1

The public file `data/state.json` is the canonical shared state. Its initial value contains empty arrays for masters, valves, assignments, history and leases. The TypeScript transport types are in `frontend/src/githubStorage.ts`. All values and Git history are public; never store credentials or information that has not been approved for publication.

## Masters

- id: permanent UUID
- name, location, ip
- active: boolean
- company, note: optional

## Valves

- id: permanent UUID, retained independently of its name or assignment
- name
- observation: current optional observation (empty string if absent)
- active: boolean

## Assignments

- valveId
- masterId
- line: A or B
- position: 1A–31A or 1B–31B, matching the line

A position within a Master can have at most one valve, and a valve can have at most one active assignment. The domain layer must enforce both constraints and valid references.

## History (append-only through the application)

- id: UUID
- date: ISO 8601 timestamp
- valveId and valveName (snapshot)
- actor: authenticated GitHub login
- operation: operation name
- from, to: nullable location snapshots — masterId, masterName, line and position
- observation: observation snapshot
- previousObservation: previous text when an observation is edited

Every installation, move, removal, rename or observation edit appends a new event in the same version-checked JSON write. Do not remove historical events or overwrite earlier observations; use new events for corrections. A removed valve retains its permanent identity. Display exactly Data, Master, Linha, Operação, Observação in the history table.

## Leases

- masterId
- holder: editor login
- editId: non-secret identifier for this editing session
- expiresAt: ISO 8601 timestamp

Leases are cooperative, public and are not authentication credentials. A cross-Master move needs both leases. The GitHub Contents API expected blob SHA protects cooperating clients from accidental lost updates. A direct collaborator can bypass UI rules; these records are not a tamper-proof audit log.

The storage transport checks the schema version and array structure. Full business validation, lease operations and history-preservation logic must be implemented and tested in the domain/UI layer before shared editing is enabled.
