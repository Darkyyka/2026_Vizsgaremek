using Microsoft.EntityFrameworkCore;
using RescueApi.Data;
using RescueApi.Services;

var builder = WebApplication.CreateBuilder(args);

// Adatbázis kapcsolat (Alapértelmezésben SQLite, nulla telepítéssel azonnal működik)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=rescue.db";
builder.Services.AddDbContext<RescueDbContext>(options =>
{
    options.UseSqlite(connectionString);
});

// E-mail szolgáltatás regisztrációja (Google SMTP MailKit)
builder.Services.AddScoped<IEmailService, EmailService>();

// CORS engedélyezése a frontend számára
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

builder.Services.AddControllers();
builder.Services.AddOpenApi();

var app = builder.Build();

// Automatikus adatbázis és mintaadatok inicializálása indításkor
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<RescueDbContext>();
    db.Database.EnsureCreated();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("AllowAll");

app.MapGet("/api/health", () => Results.Ok(new { status = "Healthy", time = DateTime.UtcNow }));

app.MapControllers();

app.Run();
