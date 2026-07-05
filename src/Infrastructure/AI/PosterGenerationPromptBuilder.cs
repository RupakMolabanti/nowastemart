using System.Globalization;
using Supermarket.Application.Posters.Models;

namespace Supermarket.Infrastructure.AI;

public static class PosterGenerationPromptBuilder
{
    public static string Build(PosterGenerationRequest request)
    {
        var offerType = NormalizeOfferType(request.OfferType);
        var headline = OfferHeadline(offerType);
        var productName = request.ProductName.Trim();
        var storeName = request.StoreName.Trim();
        var storeAddress = string.IsNullOrWhiteSpace(request.StoreAddress) ? null : request.StoreAddress.Trim();
        var validUntil = string.IsNullOrWhiteSpace(request.ValidUntil) ? null : request.ValidUntil.Trim();
        var issue = string.IsNullOrWhiteSpace(request.IssueDescription) ? null : request.IssueDescription.Trim();

        var original = FormatAud(request.OriginalPrice);
        var sale = request.SalePrice is > 0 and var sp ? FormatAud(sp) : null;
        var priceBlock = sale is not null
            ? $"Was {original}, now {sale}."
            : $"Price {original}.";

        var discountLine = request.ShowDiscountPercent && request.DiscountPercent is > 0
            ? $"Show a discount badge reading exactly \"-{request.DiscountPercent}%\"."
            : "";

        var issueLine = issue is not null
            ? $"Include this note exactly: \"{issue}\"."
            : "";

        var validLine = validUntil is not null
            ? $"Include valid-until text exactly: \"Valid until {validUntil}\"."
            : "";

        var addressLine = storeAddress is not null
            ? $"Store address exactly: \"{storeAddress}\"."
            : "";

        return
            "Design a complete professional portrait 9:16 supermarket promotion poster. " +
            "You choose the layout, typography, colour palette, lighting, and visual style — make it bold, modern, and retail-ready. " +
            "Do not use a generic template; create an original composition that fits the offer mood. " +
            $"Offer headline exactly: \"{headline}\". " +
            $"Product name exactly: \"{productName}\". " +
            $"{priceBlock} " +
            $"{discountLine} " +
            $"Store name exactly: \"{storeName}\". " +
            $"{addressLine} " +
            $"{validLine} " +
            $"{issueLine} " +
            OfferMood(offerType) +
            " All text must be spelled exactly as given, large and readable. " +
            "No watermarks, no placeholder text, no extra products, no fictional brands.";
    }

    public static string BuildWithProductPhoto(PosterGenerationRequest request)
    {
        return
            Build(request) +
            " Use the attached product photo as the hero product — preserve packaging, label text, barcodes, and colours faithfully. " +
            "Integrate the real product into your poster design; do not redraw or replace it.";
    }

    private static string NormalizeOfferType(string offerType)
    {
        var normalized = (offerType ?? "special_offer").Trim().ToLowerInvariant();
        return normalized switch
        {
            "weekly_offer" or "back_in_stock" or "damaged_product" or "special_offer" => normalized,
            _ => "special_offer"
        };
    }

    private static string OfferHeadline(string offerType) => offerType switch
    {
        "weekly_offer" => "Weekly Offer",
        "back_in_stock" => "Back in Stock",
        "damaged_product" => "Imperfect Sale",
        _ => "Special Offer"
    };

    private static string OfferMood(string offerType) => offerType switch
    {
        "weekly_offer" =>
            " Mood: premium weekly deal, cool professional supermarket lighting. ",
        "back_in_stock" =>
            " Mood: fresh restock, welcoming natural grocery feel. ",
        "damaged_product" =>
            " Mood: honest value, warm trustworthy tones — do not make the product look damaged or messy. ",
        _ =>
            " Mood: bold special-offer promo, dramatic spotlight retail energy. "
    };

    private static string FormatAud(decimal amount)
        => amount.ToString("C2", CultureInfo.GetCultureInfo("en-AU"));
}
