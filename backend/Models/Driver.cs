namespace RescueApi.Models;

public class Driver
{
    public int Id { get; set; }
    public int? UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string LicenseNumber { get; set; } = string.Empty;
    public string Status { get; set; } = "Szabad"; // Szabad, Mentésen, Szabadságon, Betegállományban
    public decimal? CurrentLat { get; set; }
    public decimal? CurrentLng { get; set; }
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public User? User { get; set; }
}
