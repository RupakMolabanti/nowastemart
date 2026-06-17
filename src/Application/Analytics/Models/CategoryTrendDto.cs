namespace Supermarket.Application.Analytics.Models;

public sealed record CategoryTrendDto(string Category, int QuantitySold, decimal Revenue);
