using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace RescueApi.Services;

public class EmailService : IEmailService
{
    private readonly IConfiguration _config;
    private readonly ILogger<EmailService> _logger;

    public EmailService(IConfiguration config, ILogger<EmailService> logger)
    {
        _config = config;
        _logger = logger;
    }

    public async Task<bool> SendRescueConfirmationAsync(
        string toEmail,
        string clientName,
        string rescueCode,
        string vehiclePlate,
        string pickupAddress,
        decimal estimatedCost)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
        {
            return false;
        }

        try
        {
            var host = _config["Smtp:Host"] ?? "smtp.gmail.com";
            var port = int.TryParse(_config["Smtp:Port"], out var p) ? p : 587;
            var senderEmail = _config["Smtp:SenderEmail"] ?? "ugyelet.flashrescue@gmail.com";
            var senderName = _config["Smtp:SenderName"] ?? "FlashRescue 0-24 Mentésközpont";
            var password = (_config["Smtp:Password"] ?? string.Empty).Replace(" ", "");
            var trackingBase = _config["App:BaseTrackingUrl"] ?? "http://localhost:5000/tracking.html";
            var trackingUrl = $"{trackingBase}?code={rescueCode}";

            var message = new MimeMessage();
            message.From.Add(new MailboxAddress(senderName, senderEmail));
            message.To.Add(new MailboxAddress(clientName, toEmail));
            message.Subject = $"Mentési megbízás rögzítve • {rescueCode} • FlashRescue 0-24";

            var builder = new BodyBuilder();
            builder.HtmlBody = $@"
<!DOCTYPE html>
<html lang=""hu"">
<head>
  <meta charset=""UTF-8"">
  <style>
    body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f1f5f9; margin: 0; padding: 20px; }}
    .container {{ max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.08); border: 1px solid #e2e8f0; }}
    .header {{ background: #0b1929; color: #ffffff; padding: 24px; text-align: center; border-bottom: 4px solid #f59e0b; }}
    .header h1 {{ margin: 0; font-size: 24px; font-weight: 800; }}
    .header span {{ color: #f59e0b; }}
    .content {{ padding: 28px; color: #334155; line-height: 1.6; }}
    .code-box {{ background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 10px; padding: 18px; text-align: center; margin: 20px 0; }}
    .code-title {{ font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 1px; }}
    .code-val {{ font-size: 32px; font-weight: 900; color: #2563eb; font-family: monospace; margin: 6px 0; }}
    .btn {{ display: inline-block; background: #f59e0b; color: #0b1929; text-decoration: none; padding: 14px 28px; font-weight: 800; border-radius: 8px; font-size: 16px; margin: 15px 0; text-align: center; }}
    .details-table {{ width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 14px; }}
    .details-table td {{ padding: 8px 12px; border-bottom: 1px solid #e2e8f0; }}
    .details-table td:first-child {{ color: #64748b; width: 40%; font-weight: 600; }}
    .footer {{ background: #f8fafc; color: #64748b; padding: 18px; text-align: center; font-size: 12px; border-top: 1px solid #e2e8f0; }}
  </style>
</head>
<body>
  <div class=""container"">
    <div class=""header"">
      <h1>FLASH<span>RESCUE</span></h1>
      <small style=""color: #cbd5e1;"">0-24 Autómentő és Segélyszolgálat • Zala vármegye & Országos</small>
    </div>
    <div class=""content"">
      <h2 style=""margin-top: 0; color: #0f172a;"">Tisztelt {clientName}!</h2>
      <p>Mentési igényét a központi diszpécserközpontunk sikeresen rögzítette. A legközelebbi szabad mentőegység kijelölése és indítása folyamatban van.</p>
      
      <div class=""code-box"">
        <div class=""code-title"">Az Ön mentési azonosítója:</div>
        <div class=""code-val"">{rescueCode}</div>
        <small style=""color: #64748b;"">Ezzel a kóddal tudja követni a mentőautót, ha kilépne a böngészőből.</small>
      </div>

      <div style=""text-align: center;"">
        <a href=""{trackingUrl}"" class=""btn"">Élő GPS Nyomkövetés Megnyitása &rarr;</a>
      </div>

      <h3 style=""font-size: 16px; margin-top: 24px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;"">Megbízás részletei:</h3>
      <table class=""details-table"">
        <tr><td>Gépjármű:</td><td><strong>{vehiclePlate}</strong></td></tr>
        <tr><td>Felvétel helye:</td><td>{pickupAddress}</td></tr>
        <tr><td>Kalkulált díj:</td><td><strong>{estimatedCost:N0} Ft</strong></td></tr>
        <tr><td>Ügyeleti telefon:</td><td><strong>+36 70 675 1503</strong></td></tr>
      </table>

      <p style=""margin-top: 25px; font-size: 13px; color: #64748b;"">
        <em>Biztonsági tanács:</em> Amennyiben autópályán vagy veszélyes szakaszon tartózkodik, kérjük vegyen fel láthatósági mellényt és álljon a szalagkorlát mögé a mentőautó kiérkezéséig!
      </p>
    </div>
    <div class=""footer"">
      &copy; 2026 FlashRescue Kft. Minden jog fenntartva.<br>
      Készítette: Bognár Dávid & Horváth Ádám • Szakmai Vizsga 2026
    </div>
  </div>
</body>
</html>
";
            message.Body = builder.ToMessageBody();

            using var client = new SmtpClient();
            // Google SMTP StartTls on 587
            await client.ConnectAsync(host, port, SecureSocketOptions.StartTls);
            await client.AuthenticateAsync(senderEmail, password);
            await client.SendAsync(message);
            await client.DisconnectAsync(true);

            _logger.LogInformation("Valódi visszaigazoló e-mail sikeresen elküldve a következő címre: {Email} (Kód: {Code})", toEmail, rescueCode);
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "E-mail küldése sikertelen a(z) {Email} címre. (Offline működés vagy helytelen SMTP jelszó)", toEmail);
            return false;
        }
    }
}
