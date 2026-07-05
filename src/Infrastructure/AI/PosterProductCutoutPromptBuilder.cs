namespace Supermarket.Infrastructure.AI;

public static class PosterProductCutoutPromptBuilder
{
    public static string Build(string? productName)
    {
        var nameHint = string.IsNullOrWhiteSpace(productName)
            ? "the product"
            : $"\"{productName.Trim()}\"";

        return
            $"Extract {nameHint} from the input photo. Remove the entire background. " +
            "Output a PNG with a fully transparent background. " +
            "Preserve packaging shape, label text, barcodes, and colours exactly — do not redraw or restyle the product. " +
            "Keep natural proportions. Center the product with a small margin. " +
            "No extra props, no text overlays, no watermarks, no coloured backdrop.";
    }
}
