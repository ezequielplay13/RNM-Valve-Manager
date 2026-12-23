using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RNM.ValveManager.Api.Data;
using RNM.ValveManager.Api.Models;

namespace RNM.ValveManager.Api.Controllers;

[ApiController]
[Route("api/masters")]
public sealed class MastersController(ValveManagerDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<Master>>> GetAll(CancellationToken ct) =>
        Ok(await db.Masters.AsNoTracking().OrderBy(x => x.Name).ToListAsync(ct));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<Master>> Get(Guid id, CancellationToken ct)
    {
        var master = await db.Masters.AsNoTracking().Include(x => x.Positions)
            .ThenInclude(x => x.CurrentValve).FirstOrDefaultAsync(x => x.Id == id, ct);
        return master is null ? NotFound() : Ok(master);
    }

    public sealed record CreateMasterRequest(string Name, string Location, string IpAddress, string? Company, string? Notes);

    [HttpPost]
    public async Task<ActionResult<Master>> Create(CreateMasterRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.Location))
            return BadRequest("Name and location are required.");
        var master = new Master { Name = request.Name.Trim(), Location = request.Location.Trim(),
            IpAddress = request.IpAddress.Trim(), Company = request.Company?.Trim(), Notes = request.Notes?.Trim() };
        for (var n = 1; n <= 31; n++)
        {
            master.Positions.Add(new ValvePosition { Line = "A", PositionNumber = n });
            master.Positions.Add(new ValvePosition { Line = "B", PositionNumber = n });
        }
        db.Masters.Add(master);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Get), new { id = master.Id }, master);
    }
}