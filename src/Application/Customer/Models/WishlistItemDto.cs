using System;

namespace Supermarket.Application.Customer.Models;

public sealed record WishlistItemDto(
    Guid ProductId);
