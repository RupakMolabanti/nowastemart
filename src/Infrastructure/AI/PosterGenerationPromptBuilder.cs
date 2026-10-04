using System.Globalization;
using System.Text;
using Supermarket.Application.Posters.Models;

namespace Supermarket.Infrastructure.AI;

public static class PosterGenerationPromptBuilder
{
    public static string Build(PosterGenerationRequest request, bool hasProductPhoto = false)
    {
        var offerType = NormalizeOfferType(request.OfferType);
        var headline = ResolveHeadline(offerType, request.CustomMessage);
        var productName = request.ProductName.Trim();
        var storeName = request.StoreName.Trim();
        var storeAddress = string.IsNullOrWhiteSpace(request.StoreAddress) ? null : request.StoreAddress.Trim();
        var validUntil = string.IsNullOrWhiteSpace(request.ValidUntil) ? null : request.ValidUntil.Trim();
        var issue = string.IsNullOrWhiteSpace(request.IssueDescription) ? null : request.IssueDescription.Trim();

        var original = FormatAud(request.OriginalPrice);
        var sale = request.SalePrice is > 0 and var sp ? FormatAud(sp) : null;

        var facts = new StringBuilder();
        facts.AppendLine($"- Offer headline: {headline}");
        facts.AppendLine($"- Product name: {productName}");
        facts.AppendLine($"- Original / was price: {original}");
        if (sale is not null)
            facts.AppendLine($"- Sale / now price: {sale}");
        if (request.ShowDiscountPercent && request.DiscountPercent is > 0)
            facts.AppendLine($"- Discount: -{request.DiscountPercent}%");
        facts.AppendLine($"- Store: {storeName}");
        if (storeAddress is not null)
            facts.AppendLine($"- Store address: {storeAddress}");
        if (validUntil is not null)
            facts.AppendLine($"- Valid until: {validUntil}");
        if (issue is not null)
            facts.AppendLine($"- Extra offer note: {issue}");
        facts.AppendLine($"- Offer type: {offerType.Replace('_', ' ')}");

        var variety = request.Regenerate
            ? "This is a regenerate — invent a clearly different design from a typical previous version (new layout, palette, and composition)."
            : "Make this design original — avoid repeating a generic dark-aisle template.";

        var photoLine = hasProductPhoto
            ? "The attached image is the real product photo. Keep packaging, colours, and label text faithful — do not replace it with a lookalike. Place it as the hero of the poster."
            : "No product photo is attached — illustrate the named product realistically from the product name alone.";

        return
            "Create one professional supermarket promotion poster in portrait 2:3 (1024×1536). " +
            "You have full creative freedom: choose any layout, typography, colour palette, lighting, props, and background that fit a bold modern grocery promo. " +
            $"{photoLine} " +
            $"{variety} " +
            "Keep a safe margin: leave roughly 8% padding from every edge so headlines, discount badges, prices, and the footer are fully inside the frame — nothing cut off. " +
            "Include the following facts as clear, readable on-poster text (spell prices, names, and dates exactly):\n" +
            facts +
            "No watermarks, no placeholder lorem text, no extra unrelated products or fictional brands.";
    }

    /// <summary>Back-compat alias used by older call sites.</summary>
    public static string BuildWithProductPhoto(PosterGenerationRequest request)
        => Build(request, hasProductPhoto: true);

    internal static string NormalizeOfferType(string offerType)
    {
        var normalized = (offerType ?? "special_offer").Trim().ToLowerInvariant();
        return normalized switch
        {
            "weekly_offer" or "back_in_stock" or "damaged_product" or "special_offer"
                or "bogo_free" or "bogo_half" or "custom_message" => normalized,
            _ => "special_offer"
        };
    }

    internal static string ResolveHeadline(string offerType, string? customMessage)
    {
        var custom = string.IsNullOrWhiteSpace(customMessage) ? null : customMessage.Trim();
        if (offerType == "custom_message")
            return custom ?? "Special Offer";
        if (custom is not null)
            return custom;

        return offerType switch
        {
            "weekly_offer" => "Weekly Offer",
            "back_in_stock" => "Back in Stock",
            "damaged_product" => "Imperfect Sale",
            "bogo_free" => "Buy 1 Get 1 Free",
            "bogo_half" => "Buy 1 Get 1 Half Price",
            "custom_message" => "Special Offer",
            _ => "Special Offer"
        };
    }

    private static string FormatAud(decimal amount)
        => amount.ToString("C2", CultureInfo.GetCultureInfo("en-AU"));
}
