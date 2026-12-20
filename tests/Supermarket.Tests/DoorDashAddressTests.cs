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

    [Fact]
    public void Builds_australian_dropoff_components()
    {
        var components = DoorDashAddress.AustraliaComponents(
            "21 luckie street",
            "Nunawading",
            "Melbourne",
            "3131");

        Assert.Equal("21 luckie street", components.street_address);
        Assert.Equal("Nunawading", components.sub_premise);
        Assert.Equal("Melbourne", components.locality);
        Assert.Equal("VIC", components.territory);
        Assert.Equal("3131", components.postal_code);
        Assert.Equal("AU", components.country);
    }

    [Theory]
    [InlineData("3131", "VIC")]
    [InlineData("2000", "NSW")]
    [InlineData("4000", "QLD")]
    [InlineData("0800", "NT")]
    [InlineData("2600", "ACT")]
    public void Maps_australian_postcodes_to_territory(string postalCode, string territory)
    {
        Assert.Equal(territory, DoorDashAddress.TerritoryFromPostcode(postalCode));
    }
}
