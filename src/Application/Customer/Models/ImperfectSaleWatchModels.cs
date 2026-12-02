namespace Supermarket.Application.Customer.Models;

public sealed record ImperfectSaleWatchStatusDto(bool Watching, DateTime? CreatedAtUtc);
