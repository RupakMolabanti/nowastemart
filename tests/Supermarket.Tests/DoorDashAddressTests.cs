using Supermarket.Infrastructure.Delivery;

namespace Supermarket.Tests;

public sealed class DoorDashAddressTests
{
    [Theory]
    [InlineData("0412 345 678", "+61412345678")]
    [InlineData("+61 412 345 678", "+61412345678")]
    [InlineData("61412345678", "+61412345678")]
    public void Converts_australian_mobiles_to_e164(string input, string expected)
    {
        Assert.Equal(expected, DoorDashAddress.ToE164Australia(input));
    }

    [Fact]
    public void Formats_australian_dropoff_address()
    {
        Assert.Equal(
            "12 High Street, Carlton, 3053, Australia",
            DoorDashAddress.FormatAustralia("12 High Street", null, "Carlton", "3053"));
    }
}
