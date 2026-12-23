namespace RNM.ValveManager.Api.Models;

public sealed class ValvePosition
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid MasterId { get; set; }
    public Master? Master { get; set; }
    public string Line { get; set; } = "A";
    public int PositionNumber { get; set; }
    public Guid? CurrentValveId { get; set; }
    public Valve? CurrentValve { get; set; }
}