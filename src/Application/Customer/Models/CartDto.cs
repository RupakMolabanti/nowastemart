using System;
using System.Collections.Generic;

namespace Supermarket.Application.Customer.Models;

public sealed record CartDto(
    Guid CartId,
    Guid StoreId,
    IReadOnlyList<CartItemDto> Items);
