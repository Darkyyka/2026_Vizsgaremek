namespace RescueApi.Models;

public class RequestStatusLog
{
    public int Id { get; set; }
    public string RequestId { get; set; } = string.Empty;
    public string? PreviousStatus { get; set; }
    public string NewStatus { get; set; } = string.Empty;
    public int? ChangedByUserId { get; set; }
    public string? Notes { get; set; }
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;

    public RescueRequest? Request { get; set; }
    public User? ChangedByUser { get; set; }
}
