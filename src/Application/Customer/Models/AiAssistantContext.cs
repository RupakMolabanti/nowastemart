namespace Supermarket.Application.Customer.Models;

public sealed record AiAssistantContext(
    string UserQuery,
    IReadOnlyList<DiscountProductDto> CandidateOffers,
    string? NutritionHint);