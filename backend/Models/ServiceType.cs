namespace RescueApi.Models;

public class ServiceType
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty; // FLATBED_TOW, WINCH_RESCUE, CRANE_RESCUE, ON_SITE_BATTERY, ON_SITE_TIRE
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal BasePrice { get; set; }
    public decimal KmPrice { get; set; }
    public bool RequiresCrane { get; set; } = false;
    public bool RequiresWinch { get; set; } = false;
}
