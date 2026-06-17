namespace Supermarket.Application.Pos.Models;

public sealed record OwnerSalesCsvImportOptions(
    DateTime RangeFromUtc,
    DateTime RangeToUtc,
    bool ReplaceExistingInRange = true);
