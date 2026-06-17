using System;
using System.Collections.Generic;

namespace Supermarket.Application.Customer.Models;

public sealed record WishlistDto(
    Guid CustomerId,
    IReadOnlyList<WishlistItemDto> Items);
