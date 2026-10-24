namespace RescueApi.Services;

public interface IEmailService
{
    Task<bool> SendRescueConfirmationAsync(
        string toEmail,
        string clientName,
        string rescueCode,
        string vehiclePlate,
        string pickupAddress,
        decimal estimatedCost
    );
}
