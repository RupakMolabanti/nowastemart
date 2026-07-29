namespace Supermarket.Application.Inventory.Models;

public sealed record LowStockRestockSuggestionDto(
    Guid ProductId,
    string ProductName,
    int AvailableQty,
    string SameLine,
    string? SameSupplier,
    decimal? SameAvgUnitCost,
    bool IsCheapestMatched,
    string? AlternativeKind,
    string? AlternativeProductName,
    string? AlternativeSupplier,
    decimal? AlternativeAvgUnitCost,
    string? AlternativeLine);