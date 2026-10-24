namespace RescueApi.Models;

public class RescueRequest
{
    public string Id { get; set; } = string.Empty; // Pl. REC-8241
    public string ClientName { get; set; } = string.Empty;
    public string ClientPhone { get; set; } = string.Empty;
    public string? ClientEmail { get; set; }
    public string VehicleType { get; set; } = "Személyautó";
    public string VehiclePlate { get; set; } = string.Empty;
    public string ProblemTypeCode { get; set; } = "FLATBED_TOW";
    public string? ProblemDescription { get; set; }
    public string PickupAddress { get; set; } = string.Empty;
    public decimal PickupLat { get; set; }
    public decimal PickupLng { get; set; }
    public string DropoffAddress { get; set; } = string.Empty;
    public decimal? DropoffLat { get; set; }
    public decimal? DropoffLng { get; set; }
    public int EstimatedKm { get; set; } = 0;
    public decimal EstimatedCost { get; set; }
    public bool IsUrgent { get; set; } = false;
    public string Status { get; set; } = "Pending"; // Pending, Assigned, OnWay, OnSite, Towing, Completed, Cancelled
    public int? AssignedDriverId { get; set; }
    public int? AssignedTruckId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }

    public Driver? AssignedDriver { get; set; }
    public TowTruck? AssignedTruck { get; set; }
}
