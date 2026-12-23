namespace RNM.ValveManager.Api.Models;

public sealed class Master
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string? Company { get; set; }
    public string Location { get; set; } = "";
    public string IpAddress { get; set; } = "";
    public string? Notes { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public ICollection<ValvePosition> Positions { get; set; } = new List<ValvePosition>();
}