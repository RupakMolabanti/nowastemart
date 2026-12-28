namespace Supermarket.Application.Groups.Models;

public sealed record GroupSummaryDto(
    Guid GroupId,
    string Name,
    string HostFirstName,
    int MemberCount,
    int OpenOrderCount,
    bool IsHost,
    bool IsClosed);

public sealed record GroupMemberDto(Guid UserId, string FirstName, bool IsHost);

public sealed record GroupOrderLineDto(
    Guid ItemId,
    Guid ProductId,
    string ProductName,
    decimal UnitPrice,
    decimal? DiscountedUnitPrice,
    int Quantity,
    Guid AddedByUserId,
    string AddedByFirstName,
    bool CanEdit);

public sealed record GroupStoreOrderDto(
    Guid GroupOrderId,
    Guid StoreId,
    string StoreName,
    string Status,
    Guid? BackupPayerUserId,
    string? BackupPayerFirstName,
    bool CanPay,
    bool CanChoosePayer,
    decimal Subtotal,
    IReadOnlyList<GroupOrderLineDto> Items,
    Guid? PlacedOrderId);

public sealed record GroupDetailDto(
    Guid GroupId,
    string Name,
    Guid HostUserId,
    string HostFirstName,
    bool IsHost,
    bool IsClosed,
    bool InviteEnabled,
    string? InviteToken,
    IReadOnlyList<GroupMemberDto> Members,
    IReadOnlyList<GroupStoreOrderDto> OpenOrders,
    IReadOnlyList<GroupStoreOrderDto> PastOrders,
    string? AddedNotice);

public sealed record GroupInvitePreviewDto(
    string GroupName,
    string HostFirstName,
    int MemberCount,
    bool CanJoin,
    string? BlockReason);

public sealed record GroupCheckoutCartDto(
    Guid GroupOrderId,
    Guid GroupId,
    string GroupName,
    Guid StoreId,
    string StoreName,
    decimal Subtotal,
    IReadOnlyList<GroupCheckoutItemDto> Items);

public sealed record GroupCheckoutItemDto(
    Guid ProductId,
    string ProductName,
    decimal UnitPrice,
    decimal? DiscountedUnitPrice,
    int Quantity,
    string? ImageUrl);
