using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.FullTextSearch;

public static class ProductFullTextSearch
{
    public static IQueryable<Product> WhereMatchesSearch(
        this IQueryable<Product> products,
        string? searchTerm)
    {
        if (string.IsNullOrWhiteSpace(searchTerm))
            return products;

        var query = searchTerm.Trim();

        return products.Where(p =>
            p.SearchVector.Matches(EF.Functions.WebSearchToTsQuery("english", query)));
    }
}