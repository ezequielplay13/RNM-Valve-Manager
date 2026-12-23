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
- Id (UUID)
- Name
- Notes (optional)
- CreatedAtUtc

## ValvePosition
- Id (UUID)
- MasterId
- Line (A or B)
- PositionNumber (1..31)
- CurrentValveId (nullable)

Unique constraint: (MasterId, Line, PositionNumber).

## ValveMovement (append-only)
- Id (UUID)
- ValveId
- EventType (Installed, Moved, Removed)
- OccurredAtUtc
- PreviousMasterId / PreviousMasterName snapshot
- PreviousLine / PreviousPositionNumber
- NewMasterId / NewMasterName snapshot
- NewLine / NewPositionNumber
- Note (optional)
- Actor (nullable until authentication is implemented)

Indexes should support lookup by valve and chronological history, and filtering by master and date.
