using SkiaSharp;

namespace Supermarket.Infrastructure.Posters;

internal static class PosterImageFitter
{
    public const int SocialWidth = 1080;
    public const int SocialHeight = 1350;
    public const int AppSize = 1080;

    public static byte[] Fit(byte[] imageBytes, string format)
    {
        var app = IsAppFormat(format);
        var width = app ? AppSize : SocialWidth;
        var height = app ? AppSize : SocialHeight;

        using var source = SKBitmap.Decode(imageBytes);
        if (source is null)
            return imageBytes;

        if (source.Width == width && source.Height == height)
            return imageBytes;

        using var resized = source.Resize(
            new SKImageInfo(width, height),
            new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));
        if (resized is null)
            return imageBytes;

        using var image = SKImage.FromBitmap(resized);
        using var data = image.Encode(SKEncodedImageFormat.Png, 90);
        return data?.ToArray() ?? imageBytes;
    }

    public static bool IsAppFormat(string? format)
        => string.Equals(format?.Trim(), "app", StringComparison.OrdinalIgnoreCase);

    public static string GenerationSize(string? format)
        => IsAppFormat(format) ? "1024x1024" : "1024x1280";
}
