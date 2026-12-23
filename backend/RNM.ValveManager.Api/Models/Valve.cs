namespace RNM.ValveManager.Api.Models;

public sealed class Valve
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string? Notes { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public ICollection<ValveMovement> Movements { get; set; } = new List<ValveMovement>();
}