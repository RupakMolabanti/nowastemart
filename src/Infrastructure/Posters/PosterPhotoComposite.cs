using System.Globalization;
using SkiaSharp;
using Supermarket.Application.Posters.Models;
using Supermarket.Infrastructure.AI;

namespace Supermarket.Infrastructure.Posters;

/// <summary>
/// Builds a retail poster by pasting the exact product photo onto an AI (or solid) background
/// and drawing offer text — so packaging is never redrawn by the image model.
/// </summary>
internal static class PosterPhotoComposite
{
    /// <summary>Final poster width. Paired with <see cref="Height"/> for a 2:3 portrait.</summary>
    public const int Width = 1024;
    /// <summary>Final poster height (2:3 / 1024×1536).</summary>
    public const int Height = 1536;

    /// <summary>Center-crop any decoded bitmap into the 2:3 poster canvas.</summary>
    public static byte[] CenterCropToPosterAspect(byte[] pngBytes)
    {
        using var source = SKBitmap.Decode(pngBytes)
            ?? throw new InvalidOperationException("Could not decode poster image.");

        using var surface = SKSurface.Create(new SKImageInfo(Width, Height, SKColorType.Rgba8888, SKAlphaType.Premul));
        var canvas = surface.Canvas;
        canvas.Clear(SKColors.Black);
        DrawBitmapCover(canvas, source, SKRect.Create(0, 0, Width, Height));

        using var image = surface.Snapshot();
        using var data = image.Encode(SKEncodedImageFormat.Png, 92);
        return data.ToArray();
    }

    public static byte[] Compose(byte[]? backgroundPng, byte[] productImageBytes, PosterGenerationRequest request)
    {
        using var product = SKBitmap.Decode(productImageBytes)
            ?? throw new InvalidOperationException("Could not decode the product photo.");

        using var surface = SKSurface.Create(new SKImageInfo(Width, Height, SKColorType.Rgba8888, SKAlphaType.Premul));
        var canvas = surface.Canvas;
        canvas.Clear(SKColors.Black);

        DrawBackground(canvas, backgroundPng);
        DrawScrims(canvas);

        var offerType = PosterGenerationPromptBuilder.NormalizeOfferType(request.OfferType);
        var headline = PosterGenerationPromptBuilder.ResolveHeadline(offerType, request.CustomMessage);
        var accent = AccentFor(offerType);
        var productName = PosterGenerationPromptBuilder.NormalizePosterProductName(request.ProductName);

        DrawHeadline(canvas, headline, accent);
        if (request.ShowDiscountPercent && request.DiscountPercent is > 0 and var pct)
            DrawDiscountBadge(canvas, pct, accent);

        DrawProductCard(canvas, product);

        var textTop = 1020f;
        textTop = DrawCenteredText(
            canvas,
            productName,
            textTop,
            40,
            SKColors.White,
            SKFontStyle.Bold,
            maxWidth: Width - 96,
            maxLines: 2);

        textTop += 24;
        textTop = DrawPrices(canvas, request, offerType, accent, textTop);

        if (!string.IsNullOrWhiteSpace(request.IssueDescription))
        {
            textTop += 16;
            textTop = DrawCenteredText(
                canvas,
                request.IssueDescription.Trim(),
                textTop,
                24,
                new SKColor(255, 220, 170),
                SKFontStyle.Normal,
                maxWidth: Width - 120,
                maxLines: 2);
        }

        DrawFooter(canvas, request);

        using var image = surface.Snapshot();
        using var data = image.Encode(SKEncodedImageFormat.Png, 92);
        return data.ToArray();
    }

    private static void DrawBackground(SKCanvas canvas, byte[]? backgroundPng)
    {
        if (backgroundPng is { Length: > 0 })
        {
            using var bg = SKBitmap.Decode(backgroundPng);
            if (bg is not null)
            {
                DrawBitmapCover(canvas, bg, SKRect.Create(0, 0, Width, Height));
                return;
            }
        }

        using var paint = new SKPaint();
        paint.Shader = SKShader.CreateLinearGradient(
            new SKPoint(0, 0),
            new SKPoint(0, Height),
            [new SKColor(18, 28, 48), new SKColor(40, 22, 28), new SKColor(12, 14, 22)],
            [0f, 0.55f, 1f],
            SKShaderTileMode.Clamp);
        canvas.DrawRect(SKRect.Create(0, 0, Width, Height), paint);
    }

    private static void DrawBitmapCover(SKCanvas canvas, SKBitmap bmp, SKRect dest)
    {
        var scale = Math.Max(dest.Width / bmp.Width, dest.Height / bmp.Height);
        var drawW = bmp.Width * scale;
        var drawH = bmp.Height * scale;
        var draw = SKRect.Create(
            dest.Left + (dest.Width - drawW) / 2f,
            dest.Top + (dest.Height - drawH) / 2f,
            drawW,
            drawH);
        using var paint = new SKPaint { IsAntialias = true, FilterQuality = SKFilterQuality.High };
        canvas.DrawBitmap(bmp, draw, paint);
    }

    private static void DrawScrims(SKCanvas canvas)
    {
        using var top = new SKPaint
        {
            Shader = SKShader.CreateLinearGradient(
                new SKPoint(0, 0),
                new SKPoint(0, 220),
                [new SKColor(0, 0, 0, 190), new SKColor(0, 0, 0, 0)],
                null,
                SKShaderTileMode.Clamp)
        };
        canvas.DrawRect(SKRect.Create(0, 0, Width, 220), top);

        using var bottom = new SKPaint
        {
            Shader = SKShader.CreateLinearGradient(
                new SKPoint(0, 900),
                new SKPoint(0, Height),
                [new SKColor(0, 0, 0, 0), new SKColor(0, 0, 0, 210)],
                null,
                SKShaderTileMode.Clamp)
        };
        canvas.DrawRect(SKRect.Create(0, 900, Width, Height - 900), bottom);
    }

    private static void DrawHeadline(SKCanvas canvas, string headline, SKColor accent)
    {
        using var typeface = SKTypeface.FromFamilyName("Arial", SKFontStyle.Bold)
            ?? SKTypeface.Default;
        using var font = new SKFont(typeface, 64);
        using var paint = new SKPaint
        {
            Color = accent,
            IsAntialias = true,
        };
        var width = font.MeasureText(headline);
        canvas.DrawText(headline, (Width - width) / 2f, 96, SKTextAlign.Left, font, paint);
    }

    private static void DrawDiscountBadge(SKCanvas canvas, int percent, SKColor accent)
    {
        const float r = 52f;
        var cx = Width - 86f;
        var cy = 88f;
        using var fill = new SKPaint { Color = accent, IsAntialias = true };
        canvas.DrawCircle(cx, cy, r, fill);
        using var ring = new SKPaint
        {
            Color = SKColors.White,
            IsAntialias = true,
            Style = SKPaintStyle.Stroke,
            StrokeWidth = 4
        };
        canvas.DrawCircle(cx, cy, r - 3, ring);

        using var typeface = SKTypeface.FromFamilyName("Arial", SKFontStyle.Bold) ?? SKTypeface.Default;
        using var font = new SKFont(typeface, 32);
        using var text = new SKPaint { Color = SKColors.White, IsAntialias = true };
        var label = $"-{percent}%";
        var w = font.MeasureText(label);
        canvas.DrawText(label, cx - w / 2f, cy + 11, SKTextAlign.Left, font, text);
    }

    private static void DrawProductCard(SKCanvas canvas, SKBitmap product)
    {
        // No frosted card — paste the real photo (studio white knocked out) onto the AI backdrop.
        using var cut = KnockOutStudioBackground(product);
        var area = SKRect.Create(64, 180, Width - 128, 780);
        var scale = Math.Min(area.Width / cut.Width, area.Height / cut.Height) * 0.92f;
        var drawW = cut.Width * scale;
        var drawH = cut.Height * scale;
        var dest = SKRect.Create(
            area.Left + (area.Width - drawW) / 2f,
            area.Top + (area.Height - drawH) / 2f,
            drawW,
            drawH);

        var shadowDest = new SKRect(dest.Left + 10, dest.Top + 14, dest.Right + 10, dest.Bottom + 14);
        using var shadowPaint = new SKPaint
        {
            Color = new SKColor(0, 0, 0, 80),
            IsAntialias = true,
            MaskFilter = SKMaskFilter.CreateBlur(SKBlurStyle.Normal, 18)
        };
        canvas.DrawBitmap(cut, shadowDest, shadowPaint);

        using var bmpPaint = new SKPaint { IsAntialias = true };
        canvas.DrawBitmap(cut, dest, bmpPaint);
    }

    /// <summary>
    /// Makes edge-connected near-white studio backgrounds transparent so catalog
    /// product squares do not show as a white box on the poster.
    /// </summary>
    private static SKBitmap KnockOutStudioBackground(SKBitmap source)
    {
        var w = source.Width;
        var h = source.Height;
        var result = new SKBitmap(w, h, SKColorType.Rgba8888, SKAlphaType.Premul);
        if (!source.CopyTo(result))
        {
            using (result)
                return source.Copy() ?? source;
        }

        static bool IsStudioBg(SKColor c)
            => c.Alpha > 8 && c.Red >= 232 && c.Green >= 232 && c.Blue >= 232;

        var visited = new bool[w * h];
        var queue = new Queue<(int x, int y)>(w + h);

        void EnqueueIfBg(int x, int y)
        {
            if ((uint)x >= (uint)w || (uint)y >= (uint)h) return;
            var i = y * w + x;
            if (visited[i]) return;
            var c = result.GetPixel(x, y);
            if (!IsStudioBg(c)) return;
            visited[i] = true;
            queue.Enqueue((x, y));
        }

        for (var x = 0; x < w; x++)
        {
            EnqueueIfBg(x, 0);
            EnqueueIfBg(x, h - 1);
        }
        for (var y = 0; y < h; y++)
        {
            EnqueueIfBg(0, y);
            EnqueueIfBg(w - 1, y);
        }

        while (queue.Count > 0)
        {
            var (x, y) = queue.Dequeue();
            result.SetPixel(x, y, SKColors.Transparent);
            EnqueueIfBg(x + 1, y);
            EnqueueIfBg(x - 1, y);
            EnqueueIfBg(x, y + 1);
            EnqueueIfBg(x, y - 1);
        }

        // Soften fringe: light pixels next to cleared background fade out.
        for (var y = 1; y < h - 1; y++)
        {
            for (var x = 1; x < w - 1; x++)
            {
                var c = result.GetPixel(x, y);
                if (c.Alpha == 0 || !IsStudioBg(c)) continue;
                var nearClear =
                    result.GetPixel(x + 1, y).Alpha == 0 ||
                    result.GetPixel(x - 1, y).Alpha == 0 ||
                    result.GetPixel(x, y + 1).Alpha == 0 ||
                    result.GetPixel(x, y - 1).Alpha == 0;
                if (nearClear)
                    result.SetPixel(x, y, SKColors.Transparent);
            }
        }

        return result;
    }

    private static float DrawPrices(
        SKCanvas canvas,
        PosterGenerationRequest request,
        string offerType,
        SKColor accent,
        float top)
    {
        var original = FormatAud(request.OriginalPrice);
        var sale = request.SalePrice is > 0 and var sp ? FormatAud(sp) : null;

        if (offerType is "bogo_free" or "bogo_half")
        {
            var line = offerType == "bogo_free"
                ? (sale is not null ? $"{sale} · 2nd FREE" : $"{original} · 2nd FREE")
                : (sale is not null ? $"{sale} · 2nd HALF PRICE" : $"{original} · 2nd HALF PRICE");
            return DrawCenteredText(canvas, line, top, 44, accent, SKFontStyle.Bold, Width - 96, 1);
        }

        if (sale is not null)
        {
            using var typeface = SKTypeface.FromFamilyName("Arial", SKFontStyle.Bold) ?? SKTypeface.Default;
            using var wasFont = new SKFont(typeface, 30);
            using var nowFont = new SKFont(typeface, 56);
            using var wasPaint = new SKPaint { Color = new SKColor(255, 255, 255, 180), IsAntialias = true };
            using var nowPaint = new SKPaint { Color = accent, IsAntialias = true };

            var wasLabel = $"WAS {original}";
            var nowLabel = $"NOW {sale}";
            var wasW = wasFont.MeasureText(wasLabel);
            var nowW = nowFont.MeasureText(nowLabel);
            var gap = 28f;
            var total = wasW + gap + nowW;
            var x = (Width - total) / 2f;

            canvas.DrawText(wasLabel, x, top + 36, SKTextAlign.Left, wasFont, wasPaint);
            using var strike = new SKPaint
            {
                Color = new SKColor(255, 90, 90),
                StrokeWidth = 3,
                IsAntialias = true,
                Style = SKPaintStyle.Stroke
            };
            canvas.DrawLine(x, top + 24, x + wasW, top + 24, strike);
            canvas.DrawText(nowLabel, x + wasW + gap, top + 40, SKTextAlign.Left, nowFont, nowPaint);
            return top + 56;
        }

        return DrawCenteredText(canvas, original, top, 52, accent, SKFontStyle.Bold, Width - 96, 1);
    }

    private static void DrawFooter(SKCanvas canvas, PosterGenerationRequest request)
    {
        var y = Height - 130f;
        y = DrawCenteredText(
            canvas,
            request.StoreName.Trim(),
            y,
            28,
            SKColors.White,
            SKFontStyle.Bold,
            Width - 100,
            1);

        if (!string.IsNullOrWhiteSpace(request.StoreAddress))
        {
            y += 8;
            y = DrawCenteredText(
                canvas,
                request.StoreAddress.Trim(),
                y,
                22,
                new SKColor(220, 226, 235),
                SKFontStyle.Normal,
                Width - 100,
                2);
        }

        if (!string.IsNullOrWhiteSpace(request.ValidUntil))
        {
            y += 10;
            DrawCenteredText(
                canvas,
                $"Valid until {request.ValidUntil.Trim()}",
                y,
                22,
                new SKColor(255, 210, 120),
                SKFontStyle.Normal,
                Width - 100,
                1);
        }
    }

    private static float DrawCenteredText(
        SKCanvas canvas,
        string text,
        float top,
        float size,
        SKColor color,
        SKFontStyle style,
        float maxWidth,
        int maxLines)
    {
        using var typeface = SKTypeface.FromFamilyName("Arial", style) ?? SKTypeface.Default;
        using var font = new SKFont(typeface, size);
        using var paint = new SKPaint { Color = color, IsAntialias = true };

        var lines = WrapLines(text, font, maxWidth, maxLines);
        var lineHeight = size * 1.2f;
        var y = top + size;
        foreach (var line in lines)
        {
            var w = font.MeasureText(line);
            canvas.DrawText(line, (Width - w) / 2f, y, SKTextAlign.Left, font, paint);
            y += lineHeight;
        }

        return y - lineHeight + 4;
    }

    private static List<string> WrapLines(string text, SKFont font, float maxWidth, int maxLines)
    {
        var words = text.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length == 0) return [""];

        var lines = new List<string>();
        var current = words[0];
        for (var i = 1; i < words.Length; i++)
        {
            var trial = current + " " + words[i];
            if (font.MeasureText(trial) <= maxWidth)
            {
                current = trial;
                continue;
            }

            lines.Add(current);
            current = words[i];
            if (lines.Count >= maxLines)
                break;
        }

        if (lines.Count < maxLines)
            lines.Add(current);
        else if (lines.Count == maxLines)
        {
            // Truncate last line if we overflowed words
            var last = lines[^1];
            while (last.Length > 3 && font.MeasureText(last + "…") > maxWidth)
                last = last[..^1];
            lines[^1] = font.MeasureText(last) > maxWidth ? last.TrimEnd() + "…" : last;
        }

        return lines;
    }

    private static SKColor AccentFor(string offerType) => offerType switch
    {
        "weekly_offer" => new SKColor(255, 210, 70),
        "back_in_stock" => new SKColor(110, 220, 150),
        "damaged_product" => new SKColor(255, 180, 90),
        "bogo_free" => new SKColor(255, 95, 95),
        "bogo_half" => new SKColor(255, 140, 70),
        _ => new SKColor(255, 210, 70)
    };

    private static string FormatAud(decimal amount)
        => amount.ToString("C2", CultureInfo.GetCultureInfo("en-AU"));
}
