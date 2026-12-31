namespace Supermarket.Application.Posters.Interfaces;

public interface IGeneratedAppPosterService
{
    Task<Guid> SaveAsync(
        Guid storeId,
        string imageBase64,
        string? productName,
        CancellationToken cancellationToken = default);
}
