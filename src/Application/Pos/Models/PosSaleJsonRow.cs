namespace Supermarket.Application.Pos.Models;

public sealed record PosSaleJsonRow(
    Guid ProductId,
    int Quantity,
    decimal UnitPrice,
    DateTime SoldAtUtc);
