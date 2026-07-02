namespace Supermarket.Infrastructure.Storage;

public sealed class AzureStorageOptions
{
    public const string SectionName = "AzureStorage";

    public string ConnectionString { get; set; } = string.Empty;
    public string ProductImagesContainer { get; set; } = "product-images";
    public string PosterBackgroundsContainer { get; set; } = "poster-backgrounds";
    public string PosInboxContainer { get; set; } = "pos-inbox";

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ConnectionString);
}
