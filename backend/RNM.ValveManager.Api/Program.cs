using Microsoft.EntityFrameworkCore;
using RNM.ValveManager.Api.Data;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy =>
    policy.WithOrigins("http://localhost:5173").AllowAnyHeader().AllowAnyMethod()));
var connection = builder.Configuration.GetConnectionString("DefaultConnection");
if (!string.IsNullOrWhiteSpace(connection))
    builder.Services.AddDbContext<ValveManagerDbContext>(options => options.UseNpgsql(connection));
var app = builder.Build();
app.UseCors("Frontend");
if (app.Environment.IsDevelopment()) { app.UseSwagger(); app.UseSwaggerUI(); }
app.MapGet("/health", () => Results.Ok(new { status = "ok", service = "RNM Valve Manager API" }));
app.MapControllers();
app.Run();