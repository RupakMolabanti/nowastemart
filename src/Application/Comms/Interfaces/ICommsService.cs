using Supermarket.Application.Comms.Models;

namespace Supermarket.Application.Comms.Interfaces;

public interface ICommsService
{
    Task<(int EmailSent, int WhatsAppSent)> BroadcastSaleAsync(SaleBroadcastRequest request, CancellationToken cancellationToken = default);
}