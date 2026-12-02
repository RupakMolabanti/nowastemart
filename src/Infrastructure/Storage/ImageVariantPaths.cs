namespace Supermarket.Infrastructure.Storage;

/// <summary>
/// URL convention for resized Azure blob variants next to the original upload.
/// Original: {guid}.jpg → card: {guid}-card.webp, detail: {guid}-detail.webp
/// </summary>
public static class ImageVariantPaths
{
    public const string CardSuffix = "-card";
    public const string DetailSuffix = "-detail";
    public const string VariantExtension = ".webp";

    public const int CardMaxEdge = 300;
    public const int DetailMaxEdge = 600;

    public static bool IsAzureBlobUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        return url.Contains(".blob.core.windows.net/", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsAlreadyVariant(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        return System.Text.RegularExpressions.Regex.IsMatch(
            url,
            @"-(card|detail)\.[a-z0-9]+(\?.*)?$",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    }

    /// <summary>Map an original blob URL to a card/detail variant URL (same directory, -card/-detail.webp).</summary>
    public static string? ToVariantUrl(string? url, string preset)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        if (!IsAzureBlobUrl(url)) return url;
        if (IsAlreadyVariant(url)) return url;

        var suffix = preset.Equals("detail", StringComparison.OrdinalIgnoreCase)
            ? DetailSuffix
            : CardSuffix;

        var qIndex = url.IndexOf('?', StringComparison.Ordinal);
        var path = qIndex >= 0 ? url[..qIndex] : url;
        var query = qIndex >= 0 ? url[qIndex..] : "";

        var lastDot = path.LastIndexOf('.');
        var lastSlash = path.LastIndexOf('/');
        if (lastDot <= lastSlash) return url;

        return path[..lastDot] + suffix + VariantExtension + query;
    }

    public static string CardBlobName(string originalBlobName)
        => VariantBlobName(originalBlobName, CardSuffix);

    public static string DetailBlobName(string originalBlobName)
        => VariantBlobName(originalBlobName, DetailSuffix);

    private static string VariantBlobName(string originalBlobName, string suffix)
    {
        var lastDot = originalBlobName.LastIndexOf('.');
        var stem = lastDot > 0 ? originalBlobName[..lastDot] : originalBlobName;
        if (stem.EndsWith(CardSuffix, StringComparison.OrdinalIgnoreCase)
            || stem.EndsWith(DetailSuffix, StringComparison.OrdinalIgnoreCase))
        {
            return stem + VariantExtension;
        }
        return stem + suffix + VariantExtension;
    }
}
