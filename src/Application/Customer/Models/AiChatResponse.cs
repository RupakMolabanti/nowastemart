namespace Supermarket.Application.Customer.Models;

public sealed record AiChatResponse(string Reply, IReadOnlyList<DiscountProductDto> SuggestedOffers);