namespace Supermarket.Application.Stores.Interfaces;

public interface IStoreGeocoder
{
    Task<(double Latitude, double Longitude)?> GeocodeAsync(
        string? addressLine1,
        string? city,
        string? postalCode,
        CancellationToken cancellationToken = default);
}