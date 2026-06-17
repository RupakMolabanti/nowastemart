using System;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Customer.Models;

public sealed record OrderTrackingEventDto(
    DateTime ChangedAtUtc,
    OrderStatus Status,
    string? Notes);
