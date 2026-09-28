using Supermarket.Domain.Enums;

namespace Supermarket.Application.Enquiries.Models;

public sealed record StoreEnquiryDto(
    Guid EnquiryId,
    Guid StoreId,
    string StoreName,
    Guid CustomerId,
    string CustomerName,
    string? CustomerEmail,
    string Subject,
    string Message,
    EnquiryStatus Status,
    string? OwnerReply,
    DateTime CreatedAtUtc,
    DateTime? RepliedAtUtc,
    DateTime? ClosedAtUtc);

public sealed record CreateEnquiryRequest(Guid StoreId, string Subject, string Message);

public sealed record ReplyEnquiryRequest(string Reply, bool Close = false);

public sealed record CustomerFollowUpRequest(string Message);
