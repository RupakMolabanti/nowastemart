namespace Supermarket.Application.Analytics.Models;

public sealed record ProductTrendDto(string ProductName, int QuantitySold, decimal Revenue);