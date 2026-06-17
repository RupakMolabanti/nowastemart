namespace Supermarket.Application.Inventory.Models;

public sealed record BarcodeCatalogImportResult(
    int ParsedRows,
    int Created,
    int Updated,
    int Skipped,
    IReadOnlyList<string> Errors);
