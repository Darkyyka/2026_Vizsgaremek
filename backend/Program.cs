using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using RescueApi.Data;
using RescueApi.Services;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// Adatbázis kapcsolat (Alapértelmezésben SQLite, nulla telepítéssel azonnal működik)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=rescue.db";
builder.Services.AddDbContext<RescueDbContext>(options =>
{
    options.UseSqlite(connectionString);
});

// E-mail szolgáltatás regisztrációja (Google SMTP MailKit)
builder.Services.AddSingleton<IEmailService, EmailService>();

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

app.MapOpenApi();
app.MapScalarApiReference(options =>
{
    options.WithTitle("FlashRescue 0-24 REST API Dokumentáció");
    options.WithTheme(ScalarTheme.Moon);
});

// Kényelmi átirányítás a /swagger címről az interaktív API felületre
app.MapGet("/swagger", () => Results.Redirect("/scalar/v1"));

app.UseCors("AllowAll");

// Frontend statikus fájlok kiszolgálása (közvetlenül a http://localhost:5000 alatt)
var frontendPath = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "..", "frontend"));
if (Directory.Exists(frontendPath))
{
    var fileProvider = new PhysicalFileProvider(frontendPath);
    app.UseDefaultFiles(new DefaultFilesOptions
    {
        FileProvider = fileProvider,
        RequestPath = ""
    });
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = fileProvider,
        RequestPath = ""
    });
}

app.MapGet("/api/health", () => Results.Ok(new { status = "Healthy", time = DateTime.UtcNow }));

// Közvetlen teszt végpont az e-mail küldéshez diagnosztikai célból
app.MapGet("/api/test-email", async (IEmailService emailService, string? to) =>
{
    var target = string.IsNullOrWhiteSpace(to) ? "davmc.hu@gmail.com" : to;
    var success = await emailService.SendRescueConfirmationAsync(
        target,
        "Teszt Felhasználó",
        "REC-TESZT",
        "AAA-123",
        "Zalaegerszeg, Teszt utca 1.",
        35000
    );
    return success
        ? Results.Ok(new { success = true, message = $"E-mail sikeresen elküldve ide: {target}" })
        : Results.BadRequest(new { success = false, message = $"E-mail küldési hiba a célcímre: {target}" });
});

app.MapControllers();

app.Run();
