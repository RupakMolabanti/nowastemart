namespace Supermarket.Application.Inventory.Models;

public sealed record ProductCategoryGroupDto(
    string Name,
    IReadOnlyList<string> Subcategories);

public sealed record ProductCategoriesResponse(
    IReadOnlyList<ProductCategoryGroupDto> Groups);