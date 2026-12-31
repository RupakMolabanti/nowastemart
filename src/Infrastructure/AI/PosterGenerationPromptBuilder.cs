using System.Globalization;
using System.Text;
using Supermarket.Application.Common;
using Supermarket.Application.Posters.Models;

namespace Supermarket.Infrastructure.AI;

public static class PosterGenerationPromptBuilder
{
    public static string Build(PosterGenerationRequest request, bool hasProductPhoto = false)
    {
        var offerType = NormalizeOfferType(request.OfferType);
        var headline = ResolveHeadline(offerType, request.CustomMessage);
        // Prefer Title Case for shouty POS names; leave already-readable titles alone
        // (so brands like "Parle-G" are not forced to "Parle-g").
        var productName = NormalizePosterProductName(request.ProductName);
        var storeName = request.StoreName.Trim();
        var storeAddress = string.IsNullOrWhiteSpace(request.StoreAddress) ? null : request.StoreAddress.Trim();
        var validUntil = string.IsNullOrWhiteSpace(request.ValidUntil) ? null : request.ValidUntil.Trim();
        var issue = string.IsNullOrWhiteSpace(request.IssueDescription) ? null : request.IssueDescription.Trim();

        var appBanner = string.Equals(request.Format?.Trim(), "app", StringComparison.OrdinalIgnoreCase);
        var original = FormatAud(request.OriginalPrice);
        var sale = request.SalePrice is > 0 and var sp ? FormatAud(sp) : null;

        var facts = new StringBuilder();
        facts.AppendLine($"- Offer headline: {headline}");
        facts.AppendLine($"- Product name (use this exact casing): {productName}");
        if (!appBanner)
        {
            facts.AppendLine($"- Original / was price: {original}");
            if (sale is not null)
                facts.AppendLine($"- Sale / now price: {sale}");
        }
        if ((appBanner || request.ShowDiscountPercent) && request.DiscountPercent is > 0)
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
            ? "This is a regenerate — invent a clearly different scene/layout from a typical previous version (new background, badge placement, and composition), but keep the product packaging recognisably the same."
            : "Make the scene original — avoid a generic dark-aisle template.";

        string photoBlock;
        if (hasProductPhoto)
        {
            photoBlock =
                "The attached image is the product reference. Recreate that same product so a shopper would recognise it — same brand, pack style, colours, and overall look. " +
                "You may clean it up, improve lighting, or use a high-quality web-style product shot of the same SKU, but do NOT invent a different package, swap brands, or change the pack design into a lookalike. " +
                "Copy the brand name, logo, and pack text exactly as printed on the reference — the product name in the facts may be a shortened till name, so never print it onto the pack itself. " +
                "Place that recognisable product as the hero of the poster. " +
                "Build the colour palette and background scene around the product's own packaging colours and what the product is (for example wheat fields and fresh rotis for atta flour).";
        }
        else
        {
            photoBlock =
                "No product photo is attached — illustrate the named product realistically from the product name alone.";
        }

        var typography =
            "Typography: spell every fact exactly as listed. " +
            $"Product name overlay must use this exact casing: \"{productName}\" — Title Case words, never shout random words in ALL CAPS mid-name. " +
            (appBanner
                ? "Do not print any price, dollar amount, Was, or Now. The only offer number allowed is the discount percentage."
                : "Pick one consistent label style for Was/Now and Valid until (either Title Case or ALL CAPS) and use it everywhere.");

        var canvas = appBanner
            ? "Create one professional supermarket promotion poster in square 1:1 (1024×1024) for a customer-app home banner. Do not print any app name, marketplace name, cart icon, or marketplace logo. "
            : "Create one professional supermarket promotion poster in portrait 4:5 (1024×1280) for Instagram, Facebook, and WhatsApp. ";

        return
            canvas +
            "Creative freedom applies to layout, background, lighting, promo badges, and typography around the product. " +
            $"{photoBlock} " +
            $"{variety} " +
            $"{typography} " +
            "Keep a safe margin: leave roughly 8% padding from every edge so headlines, discount badges, prices, and the footer are fully inside the frame — nothing cut off. " +
            "Include the following facts as clear, readable on-poster text:\n" +
            facts +
            "Do not invent a logo, emblem, or badge for the store — show the store name and address as plain text only. " +
            "No watermarks, no placeholder lorem text, no extra unrelated products or fictional brands.";
    }

    /// <summary>Title-case shouty POS names; leave already-readable titles unchanged.</summary>
    internal static string NormalizePosterProductName(string? raw)
    {
        var trimmed = (raw ?? string.Empty).Trim();
        if (trimmed.Length == 0)
            return trimmed;

        var letters = trimmed.Where(char.IsLetter).ToArray();
        if (letters.Length == 0)
            return trimmed;

        var upperRatio = letters.Count(char.IsUpper) / (double)letters.Length;
        if (upperRatio < 0.55)
            return trimmed;

        var cleaned = ProductDisplayNameCleaner.ForCustomer(null, trimmed).Trim();
        return string.IsNullOrWhiteSpace(cleaned) ? trimmed : cleaned;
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
