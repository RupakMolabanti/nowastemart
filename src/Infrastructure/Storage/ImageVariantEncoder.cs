using SkiaSharp;

namespace Supermarket.Infrastructure.Storage;

public static class ImageVariantEncoder
{
    /// <summary>Resize so the longest edge is at most <paramref name="maxEdge"/> and encode as WebP (JPEG fallback).</summary>
    public static (byte[] Bytes, string Extension, string ContentType) EncodeVariant(byte[] sourceBytes, int maxEdge)
    {
        using var bitmap = SKBitmap.Decode(sourceBytes)
            ?? throw new InvalidOperationException("Could not decode image for variant.");

        var w = bitmap.Width;
        var h = bitmap.Height;
        if (w <= 0 || h <= 0)
            throw new InvalidOperationException("Invalid image dimensions.");

        SKBitmap working = bitmap;
        SKBitmap? scaled = null;
        try
        {
            var longest = Math.Max(w, h);
            if (longest > maxEdge)
            {
                var scale = maxEdge / (float)longest;
                var nw = Math.Max(1, (int)Math.Round(w * scale));
                var nh = Math.Max(1, (int)Math.Round(h * scale));
                scaled = bitmap.Resize(new SKImageInfo(nw, nh), new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));
                if (scaled is null)
                    throw new InvalidOperationException("Image resize failed.");
                working = scaled;
            }

            using var image = SKImage.FromBitmap(working);
            var webp = image.Encode(SKEncodedImageFormat.Webp, 80);
            if (webp is not null)
                return (webp.ToArray(), ".webp", "image/webp");

            var jpeg = image.Encode(SKEncodedImageFormat.Jpeg, 82)
                ?? throw new InvalidOperationException("Image encode failed.");
            return (jpeg.ToArray(), ".jpg", "image/jpeg");
        }
        finally
        {
            scaled?.Dispose();
        }
    }
}
