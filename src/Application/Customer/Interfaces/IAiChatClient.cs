using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface IAiChatClient
{
    Task<string> GenerateReplyAsync(AiAssistantContext context, CancellationToken cancellationToken = default);
}