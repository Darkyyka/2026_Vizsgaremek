using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueApi.Data;
using RescueApi.Models;
using RescueApi.Services;

namespace RescueApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class RequestsController : ControllerBase
{
    private readonly RescueDbContext _context;
    private readonly IEmailService _emailService;
    private readonly ILogger<RequestsController> _logger;

    public RequestsController(RescueDbContext context, IEmailService emailService, ILogger<RequestsController> logger)
    {
        _context = context;
        _emailService = emailService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<RescueRequest>>> GetAll()
    {
        return await _context.RescueRequests
            .Include(r => r.AssignedDriver)
            .Include(r => r.AssignedTruck)
            .OrderByDescending(r => r.IsUrgent)
            .ThenByDescending(r => r.CreatedAt)
            .ToListAsync();
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<RescueRequest>> GetById(string id)
    {
        var request = await _context.RescueRequests
            .Include(r => r.AssignedDriver)
            .Include(r => r.AssignedTruck)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (request == null)
        {
            return NotFound(new { message = $"A keresett mentés ({id}) nem található." });
        }

        return request;
    }

    [HttpGet("driver/{driverId}/active")]
    public async Task<ActionResult<RescueRequest?>> GetActiveForDriver(int driverId)
    {
        var active = await _context.RescueRequests
            .Include(r => r.AssignedDriver)
            .Include(r => r.AssignedTruck)
            .Where(r => r.AssignedDriverId == driverId &&
                        (r.Status == "Assigned" || r.Status == "OnWay" || r.Status == "OnSite" || r.Status == "Towing"))
            .OrderByDescending(r => r.CreatedAt)
            .FirstOrDefaultAsync();

        return Ok(active);
    }

    [HttpPost]
    public async Task<ActionResult<RescueRequest>> Create([FromBody] RescueRequest request)
    {
        // Kód generálása (Pl. REC-8241)
        if (string.IsNullOrWhiteSpace(request.Id))
        {
            var randomNum = Random.Shared.Next(1000, 9999);
            request.Id = $"REC-{randomNum}";
            while (await _context.RescueRequests.AnyAsync(r => r.Id == request.Id))
            {
                randomNum = Random.Shared.Next(1000, 9999);
                request.Id = $"REC-{randomNum}";
            }
        }

        request.Status = "Pending";
        request.CreatedAt = DateTime.UtcNow;

        _context.RescueRequests.Add(request);

        // Naplózás
        _context.RequestStatusLogs.Add(new RequestStatusLog
        {
            RequestId = request.Id,
            PreviousStatus = null,
            NewStatus = "Pending",
            Notes = "Webes mentési megbízás rögzítve",
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();

        // Valódi megerősítő e-mail küldése (aszinkron, nem blokkolja a klienst)
        if (!string.IsNullOrWhiteSpace(request.ClientEmail))
        {
            _ = Task.Run(async () =>
            {
                await _emailService.SendRescueConfirmationAsync(
                    request.ClientEmail,
                    request.ClientName,
                    request.Id,
                    request.VehiclePlate,
                    request.PickupAddress,
                    request.EstimatedCost
                );
            });
        }

        return CreatedAtAction(nameof(GetById), new { id = request.Id }, request);
    }

    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(string id, [FromBody] StatusUpdateDto dto)
    {
        var request = await _context.RescueRequests.FindAsync(id);
        if (request == null) return NotFound();

        var prev = request.Status;
        request.Status = dto.Status;
        if (dto.Status == "Completed" || dto.Status == "Cancelled")
        {
            if (dto.Status == "Completed" && request.CompletedAt == null)
            {
                request.CompletedAt = DateTime.UtcNow;
            }

            // Ha volt kijelölt sofőr, tegyük újra szabaddá
            if (request.AssignedDriverId.HasValue)
            {
                var driver = await _context.Drivers.FindAsync(request.AssignedDriverId.Value);
                if (driver != null)
                {
                    driver.Status = "Szabad";
                }
            }

            // Ha volt kijelölt jármű, tegyük újra aktívvá
            if (request.AssignedTruckId.HasValue)
            {
                var truck = await _context.TowTrucks.FindAsync(request.AssignedTruckId.Value);
                if (truck != null)
                {
                    truck.ReadinessStatus = "Aktív";
                }
            }
        }

        _context.RequestStatusLogs.Add(new RequestStatusLog
        {
            RequestId = id,
            PreviousStatus = prev,
            NewStatus = dto.Status,
            Notes = dto.Notes ?? $"Státusz frissítve: {dto.Status}",
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(request);
    }

    [HttpPut("{id}/assign")]
    public async Task<IActionResult> AssignDriver(string id, [FromBody] DriverAssignmentDto dto)
    {
        var request = await _context.RescueRequests.FindAsync(id);
        if (request == null) return NotFound();

        var driver = await _context.Drivers.FindAsync(dto.DriverId);
        if (driver == null) return BadRequest(new { message = "A kijelölt sofőr nem található." });

        if (driver.Status == "Szabadságon" || driver.Status == "Betegállományban")
        {
            return BadRequest(new { message = $"A sofőr jelenleg {driver.Status.ToLower()} van, nem osztható be mentésre!" });
        }

        request.AssignedDriverId = dto.DriverId;
        request.AssignedTruckId = dto.TruckId;
        request.Status = "Assigned";
        driver.Status = "Mentésen";

        if (dto.TruckId.HasValue)
        {
            var truck = await _context.TowTrucks.FindAsync(dto.TruckId.Value);
            if (truck != null)
            {
                truck.ReadinessStatus = "Mentésen";
            }
        }

        _context.RequestStatusLogs.Add(new RequestStatusLog
        {
            RequestId = id,
            PreviousStatus = request.Status,
            NewStatus = "Assigned",
            Notes = $"Sofőr kijelölve: {driver.FullName}",
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(request);
    }

    [HttpPut("{id}/urgency")]
    public async Task<IActionResult> ToggleUrgency(string id, [FromBody] UrgencyUpdateDto dto)
    {
        var request = await _context.RescueRequests.FindAsync(id);
        if (request == null) return NotFound();

        request.IsUrgent = dto.IsUrgent;
        await _context.SaveChangesAsync();
        return Ok(request);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id)
    {
        var request = await _context.RescueRequests.FindAsync(id);
        if (request == null) return NotFound();

        _context.RescueRequests.Remove(request);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}

public class StatusUpdateDto
{
    public string Status { get; set; } = string.Empty;
    public string? Notes { get; set; }
}

public class DriverAssignmentDto
{
    public int DriverId { get; set; }
    public int? TruckId { get; set; }
}

public class UrgencyUpdateDto
{
    public bool IsUrgent { get; set; }
}
