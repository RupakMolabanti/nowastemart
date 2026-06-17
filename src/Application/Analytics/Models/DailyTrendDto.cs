namespace Supermarket.Application.Analytics.Models;

public sealed record DailyTrendDto(DateOnly Date, int QuantitySold, decimal Revenue);
