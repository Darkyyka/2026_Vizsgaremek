namespace RescueApi.Models;

public class CustomerReview
{
    public int Id { get; set; }
    public string RequestId { get; set; } = string.Empty;
    public int Rating { get; set; } = 5; // 1-5
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public RescueRequest? Request { get; set; }
}
