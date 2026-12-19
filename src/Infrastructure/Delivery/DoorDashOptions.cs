namespace Supermarket.Infrastructure.Delivery;

public sealed class DoorDashOptions
{
    public const string SectionName = "DoorDash";

    public bool Enabled { get; set; }
    public string Environment { get; set; } = "sandbox";
    public string DeveloperId { get; set; } = "";
    public string KeyId { get; set; } = "";
    public string SigningSecret { get; set; } = "";
    public string WebhookUsername { get; set; } = "";
    public string WebhookPassword { get; set; } = "";

    public bool IsConfigured =>
        Enabled
        && !string.IsNullOrWhiteSpace(DeveloperId)
        && !string.IsNullOrWhiteSpace(KeyId)
        && !string.IsNullOrWhiteSpace(SigningSecret);
}
