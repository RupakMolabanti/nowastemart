using Supermarket.Application.Customer.Models;
using Supermarket.Infrastructure.Customer;

namespace Supermarket.Tests;

public sealed class ShoppingListMatchTests
{
    [Theory]
    [InlineData("Toor Dal 1kg", "toor dal 1kg", 0)]
    [InlineData("Milk Full Cream 2L", "milk", 1)]
    [InlineData("Britannia Milk Bikis", "milk", 1)]
    [InlineData("Amul Cow Ghee 1L", "ghee", 1)]
    [InlineData("Nestle Milkmaid 400g", "milk", 2)]
    [InlineData("Haldiram's Paneer Onion Paratha 400g", "dairy", 3)]
    [InlineData("Any product", "", 3)]
    public void Ranks_how_closely_a_product_name_matches(string productName, string term, int expected)
    {
        Assert.Equal(expected, ShoppingListService.MatchTier(productName, term));
    }

    [Fact]
    public void Whole_word_match_beats_part_of_a_word()
    {
        Assert.True(
            ShoppingListService.MatchTier("Full Cream Milk 2L", "milk")
            < ShoppingListService.MatchTier("Nestle Milkmaid 400g", "milk"));
    }

    [Fact]
    public void Treats_search_text_literally()
    {
        Assert.Equal(1, ShoppingListService.MatchTier("Dal (Toor) 1kg", "(toor)"));
        Assert.Equal(3, ShoppingListService.MatchTier("Toor Dal 1kg", "t.or"));
    }

    [Fact]
    public void Suggestions_leave_out_products_that_are_out_of_stock()
    {
        var inStock = Offer("Full Cream Milk 2L", "Ashok Bombay", available: 4, price: 3.5m);
        var soldOut = Offer("Full Cream Milk 2L", "Other Store", available: 0, price: 2.9m);
        var onlySoldOut = Offer("Skim Milk 1L", "Ashok Bombay", available: 0, price: 2.2m);

        var suggestions = ShoppingListService.GroupSuggestions([inStock, soldOut, onlySoldOut], "milk");

        var suggestion = Assert.Single(suggestions);
        Assert.Equal("Full Cream Milk 2L", suggestion.Name);
        Assert.Equal(inStock.ProductId, suggestion.Best.ProductId);
        Assert.Empty(suggestion.OtherStores);
    }

    private static ShoppingListOfferDto Offer(string name, string store, int available, decimal price) =>
        new(Guid.NewGuid(), name, Guid.NewGuid(), store, price, price, available, available > 0);
}
