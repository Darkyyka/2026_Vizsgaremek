namespace RescueApi.Models;

public class Invoice
{
    public int Id { get; set; }
    public string RequestId { get; set; } = string.Empty;
    public string InvoiceNumber { get; set; } = string.Empty;
    public decimal NetAmount { get; set; }
    public decimal VatAmount { get; set; }
    public decimal GrossAmount { get; set; }
    public string PaymentMethod { get; set; } = "Készpénz"; // Készpénz, Bankkártya, Átutalás, Biztosítós közvetlen
    public bool IsPaid { get; set; } = false;
    public DateTime IssuedAt { get; set; } = DateTime.UtcNow;

    public RescueRequest? Request { get; set; }
}
