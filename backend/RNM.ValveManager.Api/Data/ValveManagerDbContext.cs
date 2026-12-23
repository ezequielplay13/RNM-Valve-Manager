using Microsoft.EntityFrameworkCore;
using RNM.ValveManager.Api.Models;

namespace RNM.ValveManager.Api.Data;

public sealed class ValveManagerDbContext(DbContextOptions<ValveManagerDbContext> options) : DbContext(options)
{
    public DbSet<Master> Masters => Set<Master>();
    public DbSet<Valve> Valves => Set<Valve>();
    public DbSet<ValvePosition> ValvePositions => Set<ValvePosition>();
    public DbSet<ValveMovement> ValveMovements => Set<ValveMovement>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Master>().HasIndex(x => x.Name);
        modelBuilder.Entity<ValvePosition>()
            .HasIndex(x => new { x.MasterId, x.Line, x.PositionNumber }).IsUnique();
        modelBuilder.Entity<ValvePosition>()
            .ToTable(t => t.HasCheckConstraint("CK_ValvePosition_Line", "\"Line\" IN ('A','B')"));
        modelBuilder.Entity<ValvePosition>()
            .ToTable(t => t.HasCheckConstraint("CK_ValvePosition_Number", "\"PositionNumber\" BETWEEN 1 AND 31"));
        modelBuilder.Entity<ValvePosition>().HasOne(x => x.CurrentValve)
            .WithMany().HasForeignKey(x => x.CurrentValveId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<ValveMovement>().HasIndex(x => new { x.ValveId, x.OccurredAtUtc });
        modelBuilder.Entity<ValveMovement>().HasOne(x => x.Valve)
            .WithMany(x => x.Movements).HasForeignKey(x => x.ValveId).OnDelete(DeleteBehavior.Restrict);
    }

    public override int SaveChanges()
    {
        EnsureMovementHistoryIsAppendOnly();
        return base.SaveChanges();
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        EnsureMovementHistoryIsAppendOnly();
        return base.SaveChangesAsync(cancellationToken);
    }

    private void EnsureMovementHistoryIsAppendOnly()
    {
        if (ChangeTracker.Entries<ValveMovement>().Any(e => e.State is EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("Valve movement history is append-only and cannot be changed or deleted.");
    }
}