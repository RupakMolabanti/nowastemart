namespace Supermarket.Application.Analytics.Models;

public sealed record OrderSuggestionsResponse(
    Guid StoreId,
    DateTime RangeFromUtc,
    DateTime RangeToUtc,
    int PeriodDays,
    string Summary,
    IReadOnlyList<OrderSuggestionLine> OrderNow,
    IReadOnlyList<OrderSuggestionLine> SkipForNow);
