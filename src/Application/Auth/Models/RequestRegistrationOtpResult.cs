namespace Supermarket.Application.Auth.Models;

public static class RegistrationOtpStatus
{
    public const string Sent = "Sent";
    public const string AddPassword = "AddPassword";
    public const string AlreadyRegistered = "AlreadyRegistered";
}

/// <summary>
/// <see cref="RegistrationOtpStatus.AddPassword"/> means the email belongs to a Google/Apple-only account;
/// the code adds a password to that same account instead of creating a new one.
/// </summary>
public sealed record RequestRegistrationOtpResult(string Status, string Message, string? Provider = null);
