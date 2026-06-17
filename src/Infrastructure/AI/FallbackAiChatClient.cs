using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;

namespace Supermarket.Infrastructure.AI;

public sealed class FallbackAiChatClient : IAiChatClient
{
    public Task<string> GenerateReplyAsync(AiAssistantContext context, CancellationToken cancellationToken = default)
    {
        var top = context.CandidateOffers.Take(3).Select(o => $"{o.ProductName} ({o.DiscountPercent}% off)");
        var list = top.Any() ? string.Join(", ", top) : "no discounted items right now";
        var nutrition = string.IsNullOrWhiteSpace(context.NutritionHint) ? string.Empty : $" Nutrition tip: {context.NutritionHint}.";
        var reply = $"Based on your query, I found {list}.{nutrition}";
        return Task.FromResult(reply);
    }
}