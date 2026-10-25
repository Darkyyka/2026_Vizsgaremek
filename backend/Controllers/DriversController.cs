using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueApi.Data;
using RescueApi.Models;

namespace RescueApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DriversController : ControllerBase
{
    private readonly RescueDbContext _context;

    public DriversController(RescueDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Driver>>> GetAll()
    {
        return await _context.Drivers.OrderBy(d => d.FullName).ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<Driver>> Create([FromBody] Driver driver)
    {
        _context.Drivers.Add(driver);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetAll), new { id = driver.Id }, driver);
    }

    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] DriverStatusDto dto)
    {
        var driver = await _context.Drivers.FindAsync(id);
        if (driver == null) return NotFound();

        driver.Status = dto.Status;
        await _context.SaveChangesAsync();
        return Ok(driver);
    }

    [HttpPut("{id}/location")]
    public async Task<IActionResult> UpdateLocation(int id, [FromBody] DriverLocationDto dto)
    {
        var driver = await _context.Drivers.FindAsync(id);
        if (driver == null) return NotFound();

        driver.CurrentLat = dto.Lat;
        driver.CurrentLng = dto.Lng;
        await _context.SaveChangesAsync();
        return Ok(new { success = true, driver.Id, driver.CurrentLat, driver.CurrentLng });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(int id)
    {
        var driver = await _context.Drivers.FindAsync(id);
        if (driver == null) return NotFound();

        _context.Drivers.Remove(driver);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}

public class DriverStatusDto
{
    public string Status { get; set; } = "Szabad";
}

public class DriverLocationDto
{
    public decimal Lat { get; set; }
    public decimal Lng { get; set; }
}
