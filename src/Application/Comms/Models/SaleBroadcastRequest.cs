namespace Supermarket.Application.Comms.Models;

public sealed record SaleBroadcastRequest(Guid StoreId, string Message, bool SendEmail = true, bool SendWhatsApp = true);