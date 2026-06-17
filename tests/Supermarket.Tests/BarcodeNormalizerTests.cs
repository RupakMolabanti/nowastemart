using Supermarket.Application.Common;

namespace Supermarket.Tests;

public sealed class BarcodeNormalizerTests
{
    [Theory]
    [InlineData("9300123456789", "9300123456789")]
    [InlineData(" 9300-1234-5678-9 ", "9300123456789")]
    public void DigitsOnly_strips_non_digits(string input, string expected)
        => Assert.Equal(expected, BarcodeNormalizer.DigitsOnly(input));

    [Fact]
    public void MatchKeys_includes_ean13_from_upc12()
    {
        var keys = BarcodeNormalizer.MatchKeys("123456789012");
        Assert.Contains("0123456789012", keys);
        Assert.Contains("123456789012", keys);
    }
}
