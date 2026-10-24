using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueApi.Data;
using RescueApi.Models;

namespace RescueApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TrucksController : ControllerBase
{
    private readonly RescueDbContext _context;

    public TrucksController(RescueDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<TowTruck>>> GetAll()
    {
        return await _context.TowTrucks.OrderBy(t => t.PlateNumber).ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<TowTruck>> Create([FromBody] TowTruck truck)
    {
        _context.TowTrucks.Add(truck);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetAll), new { id = truck.Id }, truck);
    }

    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] TruckStatusDto dto)
    {
        var truck = await _context.TowTrucks.FindAsync(id);
        if (truck == null) return NotFound();

        truck.ReadinessStatus = dto.Status;
        await _context.SaveChangesAsync();
        return Ok(truck);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(int id)
    {
        var truck = await _context.TowTrucks.FindAsync(id);
        if (truck == null) return NotFound();

        _context.TowTrucks.Remove(truck);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}

public class TruckStatusDto
{
    public string Status { get; set; } = "Aktív";
}
