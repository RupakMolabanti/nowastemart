using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;
using Supermarket.Application.Comms.Interfaces;

namespace Supermarket.Infrastructure.Comms;

public sealed class SmtpEmailSender : IEmailSender
{
    private readonly SmtpOptions _options;

    public SmtpEmailSender(IOptions<SmtpOptions> options)
    {
        _options = options.Value;
    }

    public async Task<bool> SendAsync(string to, string subject, string body, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_options.Host) || string.IsNullOrWhiteSpace(_options.FromEmail))
            return false;

        using var client = new SmtpClient(_options.Host, _options.Port)
        {
            EnableSsl = _options.EnableSsl,
            Credentials = string.IsNullOrWhiteSpace(_options.Username)
                ? CredentialCache.DefaultNetworkCredentials
                : new NetworkCredential(_options.Username, _options.Password)
        };

        using var msg = new MailMessage
        {
            From = new MailAddress(_options.FromEmail, _options.FromName),
            Subject = subject,
            Body = body,
            IsBodyHtml = false
        };
        msg.To.Add(to);

        if (!string.IsNullOrWhiteSpace(_options.ReplyToEmail))
            msg.ReplyToList.Add(new MailAddress(_options.ReplyToEmail));

        await client.SendMailAsync(msg, cancellationToken);
        return true;
    }
}