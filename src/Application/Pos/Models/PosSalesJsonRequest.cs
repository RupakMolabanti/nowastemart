namespace Supermarket.Application.Pos.Models;

public sealed record PosSalesJsonRequest(IReadOnlyList<PosSaleJsonRow> Sales);
