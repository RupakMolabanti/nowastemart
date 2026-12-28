using Supermarket.Application.Groups.Models;

namespace Supermarket.Application.Groups.Interfaces;

public interface IGroupOrderService
{
    Task<IReadOnlyList<GroupSummaryDto>> ListMineAsync(CancellationToken cancellationToken = default);
    Task<GroupDetailDto> CreateAsync(string name, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> GetAsync(Guid groupId, CancellationToken cancellationToken = default);
    Task<GroupInvitePreviewDto> PreviewInviteAsync(string token, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> JoinAsync(string token, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> RenameAsync(Guid groupId, string name, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> RotateInviteAsync(Guid groupId, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> SetInviteEnabledAsync(Guid groupId, bool enabled, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> CloseAsync(Guid groupId, CancellationToken cancellationToken = default);
    Task LeaveAsync(Guid groupId, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> RemoveMemberAsync(Guid groupId, Guid memberUserId, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> AddItemAsync(Guid groupId, Guid productId, int quantity, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> SetItemQuantityAsync(Guid groupId, Guid itemId, int quantity, CancellationToken cancellationToken = default);
    Task<GroupDetailDto> SetBackupPayerAsync(Guid groupId, Guid groupOrderId, Guid? memberUserId, CancellationToken cancellationToken = default);
    Task<GroupCheckoutCartDto> GetCheckoutCartAsync(Guid groupOrderId, CancellationToken cancellationToken = default);
}
