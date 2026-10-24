using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueApi.Data;
using RescueApi.Models;

namespace RescueApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ServicesController : ControllerBase
{
    private readonly RescueDbContext _context;

    public ServicesController(RescueDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<ServiceType>>> GetAll()
    {
        return await _context.ServiceTypes.ToListAsync();
    }
}
