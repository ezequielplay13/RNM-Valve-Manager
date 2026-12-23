using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RNM.ValveManager.Api.Data;
using RNM.ValveManager.Api.Models;

namespace RNM.ValveManager.Api.Controllers;

[ApiController]
[Route("api")]
public sealed class ValvesController(ValveManagerDbContext db) : ControllerBase
{
    public sealed record CreateValveRequest(string Name, string? Notes, Guid MasterId, string Line, int PositionNumber, string? MovementNote);
    public sealed record MoveValveRequest(Guid MasterId, string Line, int PositionNumber, string? Note);
    public sealed record RemoveValveRequest(string? Note);

    [HttpPost("valves")]
    public async Task<ActionResult<Valve>> Create(CreateValveRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Name)) return BadRequest("Valve name is required.");
        if (!ValidPosition(request.Line, request.PositionNumber)) return BadRequest("Line must be A or B and position must be 1..31.");
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var target = await db.ValvePositions.Include(p => p.Master)
            .FirstOrDefaultAsync(p => p.MasterId == request.MasterId && p.Line == request.Line && p.PositionNumber == request.PositionNumber, ct);
        if (target is null) return NotFound("Target position does not exist.");
        if (target.CurrentValveId is not null) return Conflict("Target position is already occupied.");
        var valve = new Valve { Name = request.Name.Trim(), Notes = request.Notes?.Trim() };
        db.Valves.Add(valve);
        target.CurrentValveId = valve.Id;
        db.ValveMovements.Add(new ValveMovement { Valve = valve, EventType = "Installed",
            NewMasterId = target.MasterId, NewMasterName = target.Master!.Name, NewLine = target.Line,
            NewPositionNumber = target.PositionNumber, Note = request.MovementNote?.Trim() });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return CreatedAtAction(nameof(GetHistory), new { valveId = valve.Id }, valve);
    }

    [HttpPost("valves/{valveId:guid}/move")]
    public async Task<IActionResult> Move(Guid valveId, MoveValveRequest request, CancellationToken ct)
    {
        if (!ValidPosition(request.Line, request.PositionNumber)) return BadRequest("Line must be A or B and position must be 1..31.");
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var source = await db.ValvePositions.Include(p => p.Master).Include(p => p.CurrentValve)
            .FirstOrDefaultAsync(p => p.CurrentValveId == valveId, ct);
        if (source is null) return NotFound("Valve has no current position.");
        var target = await db.ValvePositions.Include(p => p.Master)
            .FirstOrDefaultAsync(p => p.MasterId == request.MasterId && p.Line == request.Line && p.PositionNumber == request.PositionNumber, ct);
        if (target is null) return NotFound("Target position does not exist.");
        if (target.CurrentValveId is not null) return Conflict("Target position is already occupied.");
        target.CurrentValveId = valveId; source.CurrentValveId = null;
        db.ValveMovements.Add(new ValveMovement { ValveId = valveId, EventType = "Moved",
            PreviousMasterId = source.MasterId, PreviousMasterName = source.Master!.Name,
            PreviousLine = source.Line, PreviousPositionNumber = source.PositionNumber,
            NewMasterId = target.MasterId, NewMasterName = target.Master!.Name,
            NewLine = target.Line, NewPositionNumber = target.PositionNumber, Note = request.Note?.Trim() });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return NoContent();
    }

    [HttpPost("valves/{valveId:guid}/remove")]
    public async Task<IActionResult> Remove(Guid valveId, RemoveValveRequest request, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var source = await db.ValvePositions.Include(p => p.Master)
            .FirstOrDefaultAsync(p => p.CurrentValveId == valveId, ct);
        if (source is null) return NotFound("Valve has no current position.");
        source.CurrentValveId = null;
        db.ValveMovements.Add(new ValveMovement { ValveId = valveId, EventType = "Removed",
            PreviousMasterId = source.MasterId, PreviousMasterName = source.Master!.Name,
            PreviousLine = source.Line, PreviousPositionNumber = source.PositionNumber, Note = request.Note?.Trim() });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return NoContent();
    }

    [HttpGet("valves/{valveId:guid}/history")]
    public async Task<IActionResult> GetHistory(Guid valveId, CancellationToken ct)
    {
        var exists = await db.Valves.AnyAsync(v => v.Id == valveId, ct);
        if (!exists) return NotFound();
        return Ok(await db.ValveMovements.AsNoTracking().Where(m => m.ValveId == valveId)
            .OrderBy(m => m.OccurredAtUtc).ToListAsync(ct));
    }

    [HttpGet("history")]
    public async Task<IActionResult> GetAllHistory(CancellationToken ct) =>
        Ok(await db.ValveMovements.AsNoTracking().OrderByDescending(m => m.OccurredAtUtc).Take(500).ToListAsync(ct));

    private static bool ValidPosition(string line, int number) => (line == "A" || line == "B") && number is >= 1 and <= 31;
}