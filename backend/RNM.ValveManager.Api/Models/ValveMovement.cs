namespace RNM.ValveManager.Api.Models;

public sealed class ValveMovement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ValveId { get; set; }
    public Valve? Valve { get; set; }
    public string EventType { get; set; } = "Installed";
    public DateTime OccurredAtUtc { get; set; } = DateTime.UtcNow;
    public Guid? PreviousMasterId { get; set; }
    public string? PreviousMasterName { get; set; }
    public string? PreviousLine { get; set; }
    public int? PreviousPositionNumber { get; set; }
    public Guid? NewMasterId { get; set; }
    public string? NewMasterName { get; set; }
    public string? NewLine { get; set; }
    public int? NewPositionNumber { get; set; }

    // Snapshot of the valve's observation before and after this event.
    // These values are immutable historical facts, independent of Valve.Notes.
    public string? PreviousValveNotes { get; set; }
    public string? ValveNotesSnapshot { get; set; }

    // Observation specific to this movement/event (e.g. reason for transfer).
    public string? Note { get; set; }
    public string? Actor { get; set; }
}