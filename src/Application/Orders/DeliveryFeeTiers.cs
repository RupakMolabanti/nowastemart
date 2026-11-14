using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Supermarket.Application.Orders;

public sealed record DeliveryFeeTierDto(decimal? UpToAmount, decimal Fee);

/// <summary>
/// Order-value delivery fee brackets. Each finite tier applies when subtotal &lt; UpToAmount.
/// The last tier should have UpToAmount null (open-ended).
/// </summary>
public static class DeliveryFeeTiers
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public static IReadOnlyList<DeliveryFeeTierDto> Parse(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return [];

        try
        {
            var tiers = JsonSerializer.Deserialize<List<DeliveryFeeTierDto>>(json, JsonOptions);
            return tiers is null ? [] : Normalize(tiers);
        }
        catch (JsonException)
        {
            return [];
        }
    }

    public static string? Serialize(IEnumerable<DeliveryFeeTierDto>? tiers)
    {
        var list = Normalize(tiers ?? []);
        if (list.Count == 0)
            return null;
        return JsonSerializer.Serialize(list, JsonOptions);
    }

    public static IReadOnlyList<DeliveryFeeTierDto> Normalize(IEnumerable<DeliveryFeeTierDto> tiers)
    {
        var cleaned = tiers
            .Select(t => new DeliveryFeeTierDto(
                t.UpToAmount is null ? null : RoundMoney(Math.Max(0m, t.UpToAmount.Value)),
                RoundMoney(Math.Max(0m, t.Fee))))
            .ToList();

        var finite = cleaned
            .Where(t => t.UpToAmount is not null)
            .OrderBy(t => t.UpToAmount)
            .ToList();
        var open = cleaned.LastOrDefault(t => t.UpToAmount is null);

        var result = new List<DeliveryFeeTierDto>();
        decimal? prev = null;
        foreach (var tier in finite)
        {
            if (prev is not null && tier.UpToAmount!.Value <= prev.Value)
                continue;
            result.Add(tier);
            prev = tier.UpToAmount;
        }

        if (open is not null)
            result.Add(open);
        else if (result.Count > 0)
            result.Add(new DeliveryFeeTierDto(null, result[^1].Fee));

        return result;
    }

    public static void Validate(
        decimal minOrder,
        IReadOnlyList<DeliveryFeeTierDto> tiers,
        bool deliveryEnabled)
    {
        if (!deliveryEnabled)
            return;

        var normalized = Normalize(tiers);
        if (normalized.Count == 0)
            throw new InvalidOperationException("Add at least one delivery fee tier.");

        if (normalized[^1].UpToAmount is not null)
            throw new InvalidOperationException("The last delivery fee tier must be open-ended (no upper amount).");

        decimal? prev = null;
        foreach (var tier in normalized)
        {
            if (tier.Fee < 0m)
                throw new InvalidOperationException("Delivery fees cannot be negative.");

            if (tier.UpToAmount is null)
                continue;

            if (tier.UpToAmount.Value <= 0m)
                throw new InvalidOperationException("Tier upper amounts must be greater than zero.");

            if (prev is not null && tier.UpToAmount.Value <= prev.Value)
                throw new InvalidOperationException("Tier upper amounts must increase.");

            prev = tier.UpToAmount;
        }

        var firstFinite = normalized.FirstOrDefault(t => t.UpToAmount is not null);
        if (firstFinite?.UpToAmount is decimal firstUpTo && firstUpTo <= minOrder)
            throw new InvalidOperationException("The first tier upper amount must be greater than the minimum order.");
    }

    public static decimal Resolve(
        decimal discountedSubtotal,
        decimal minOrder,
        IReadOnlyList<DeliveryFeeTierDto> tiers,
        decimal flatFallback)
    {
        var normalized = Normalize(tiers);
        if (normalized.Count == 0)
            return Math.Max(0m, flatFallback);

        foreach (var tier in normalized)
        {
            if (tier.UpToAmount is null || discountedSubtotal < tier.UpToAmount.Value)
                return Math.Max(0m, tier.Fee);
        }

        return Math.Max(0m, normalized[^1].Fee);
    }

    public static decimal ResolveFromStoreJson(
        decimal discountedSubtotal,
        decimal minOrder,
        string? tiersJson,
        decimal flatFallback)
        => Resolve(discountedSubtotal, minOrder, Parse(tiersJson), flatFallback);

    public static string Preview(decimal minOrder, IReadOnlyList<DeliveryFeeTierDto> tiers)
    {
        var normalized = Normalize(tiers);
        if (normalized.Count == 0)
            return string.Empty;

        var lines = new List<string>();
        decimal lower = Math.Max(0m, minOrder);
        foreach (var tier in normalized)
        {
            var feeLabel = tier.Fee <= 0m
                ? "Free"
                : tier.Fee.ToString("C", CultureInfo.GetCultureInfo("en-AU"));

            if (tier.UpToAmount is null)
            {
                lines.Add($"{FormatMoney(lower)} and above — {feeLabel}");
            }
            else
            {
                lines.Add(
                    lower <= 0m
                        ? $"Under {FormatMoney(tier.UpToAmount.Value)} — {feeLabel}"
                        : $"{FormatMoney(lower)} – under {FormatMoney(tier.UpToAmount.Value)} — {feeLabel}");
                lower = tier.UpToAmount.Value;
            }
        }

        return string.Join("\n", lines);
    }

    private static decimal RoundMoney(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    private static string FormatMoney(decimal value)
        => value.ToString("C", CultureInfo.GetCultureInfo("en-AU"));
}