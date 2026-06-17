using System;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Customer.Models;

public sealed record OrderDto(
    Guid OrderId,
    Guid StoreId,
    OrderStatus Status,
    decimal TotalAmount,
    DateTime? PlacedAtUtc);
