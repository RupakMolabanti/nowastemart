using System;

namespace Supermarket.Application.Customer.Models;

public sealed record CartItemDto(
    Guid ProductId,
    int Quantity);
