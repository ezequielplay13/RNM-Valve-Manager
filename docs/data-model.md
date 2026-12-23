# Data model

## Master
- Id (UUID)
- Name
- Company (optional initially)
- Location
- IpAddress
- Notes (optional)
- IsActive
- CreatedAtUtc
- UpdatedAtUtc

## Valve
- Id (UUID, permanent)
- Name
- Notes (current observation, optional)
- CreatedAtUtc

## ValvePosition
- Id (UUID)
- MasterId
- Line (A or B)
- PositionNumber (1..31)
- CurrentValveId (nullable)

Unique constraint: (MasterId, Line, PositionNumber).

## ValveMovement (append-only audit log)
- Id (UUID)
- ValveId
- EventType (Installed, Moved, Removed, ObservationUpdated)
- OccurredAtUtc
- PreviousMasterId / PreviousMasterName snapshot
- PreviousLine / PreviousPositionNumber
- NewMasterId / NewMasterName snapshot
- NewLine / NewPositionNumber
- PreviousValveNotes (the valve observation before the event)
- ValveNotesSnapshot (the valve observation after/during the event)
- Note (optional event-specific observation, such as the reason for a transfer)
- Actor (nullable until authentication is implemented)

Every install, move and removal stores the valve observation snapshot. Updating a valve observation creates a separate ObservationUpdated event with both the previous and new text, rather than silently replacing historical information. The current observation remains on Valve.Notes for convenient display; historical snapshots remain on ValveMovement.

Indexes should support lookup by valve and chronological history, and filtering by master and date.
