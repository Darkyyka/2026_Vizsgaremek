namespace RescueApi.Models;

public class TowTruck
{
    public int Id { get; set; }
    public string PlateNumber { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string TruckType { get; set; } = string.Empty;
    public int CapacityKg { get; set; }
    public string ReadinessStatus { get; set; } = "Aktív"; // Aktív, Karbantartás alatt, Javításra vár
    public bool HasWinch { get; set; } = true;
    public bool HasCrane { get; set; } = false;
    public DateTime? LastMaintenanceDate { get; set; }
}
