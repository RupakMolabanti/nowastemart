using System.Reflection;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Suppliers.Interfaces;
using Supermarket.Application.Suppliers.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Suppliers;

public sealed class StoreSupplierService : IStoreSupplierService
{
    private static readonly Lazy<IReadOnlyList<string>> SeedNames = new(LoadSeedNames);

    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;

    public StoreSupplierService(IApplicationDbContext db, IStoreScopeService storeScope)
    {
        _db = db;
        _storeScope = storeScope;
    }

    public async Task<IReadOnlyList<StoreSupplierDto>> ListAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        await EnsureSeededAsync(storeId, cancellationToken);

        return await _db.StoreSuppliers.AsNoTracking()
            .Where(s => s.StoreId == storeId && s.IsActive)
            .OrderBy(s => s.Name)
            .Select(s => new StoreSupplierDto(s.Id, s.Name, s.InvoiceReadPrompt))
            .ToListAsync(cancellationToken);
    }

    public async Task<StoreSupplierDto> CreateAsync(Guid storeId, string name, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var trimmed = NormalizeName(name)
            ?? throw new InvalidOperationException("Supplier name is required.");

        var existing = await _db.StoreSuppliers
            .FirstOrDefaultAsync(
                s => s.StoreId == storeId && s.Name.ToLower() == trimmed.ToLower(),
                cancellationToken);

        if (existing is not null)
        {
            if (!existing.IsActive)
            {
                existing.IsActive = true;
                existing.UpdatedAtUtc = DateTime.UtcNow;
                await _db.SaveChangesAsync(cancellationToken);
            }

            return new StoreSupplierDto(existing.Id, existing.Name, existing.InvoiceReadPrompt);
        }

        var supplier = new StoreSupplier
        {
            StoreId = storeId,
            Name = trimmed,
            IsActive = true
        };
        _db.StoreSuppliers.Add(supplier);
        await _db.SaveChangesAsync(cancellationToken);
        return new StoreSupplierDto(supplier.Id, supplier.Name, supplier.InvoiceReadPrompt);
    }

    public async Task<StoreSupplierDto> UpdateInvoiceReadPromptAsync(
        Guid storeId,
        Guid supplierId,
        string? invoiceReadPrompt,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var supplier = await _db.StoreSuppliers
            .FirstOrDefaultAsync(s => s.Id == supplierId && s.StoreId == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Supplier was not found.");

        var trimmed = NormalizePrompt(invoiceReadPrompt);
        supplier.InvoiceReadPrompt = trimmed;
        supplier.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return new StoreSupplierDto(supplier.Id, supplier.Name, supplier.InvoiceReadPrompt);
    }

    public async Task<string?> GetInvoiceReadPromptByNameAsync(
        Guid storeId,
        string? supplierName,
        CancellationToken cancellationToken = default)
    {
        var trimmed = NormalizeName(supplierName);
        if (trimmed is null)
            return null;

        return await _db.StoreSuppliers.AsNoTracking()
            .Where(s => s.StoreId == storeId && s.IsActive && s.Name.ToLower() == trimmed.ToLower())
            .Select(s => s.InvoiceReadPrompt)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task EnsureSeededAsync(Guid storeId, CancellationToken cancellationToken)
    {
        var any = await _db.StoreSuppliers.AsNoTracking()
            .AnyAsync(s => s.StoreId == storeId, cancellationToken);
        if (any)
            return;

        var seed = SeedNames.Value;
        if (seed.Count == 0)
            return;

        foreach (var name in seed)
        {
            _db.StoreSuppliers.Add(new StoreSupplier
            {
                StoreId = storeId,
                Name = name,
                IsActive = true
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    private static string? NormalizeName(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;
        var trimmed = value.Trim();
        return trimmed.Length > 200 ? trimmed[..200] : trimmed;
    }

    private static string? NormalizePrompt(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;
        var trimmed = value.Trim();
        return trimmed.Length > 8000 ? trimmed[..8000] : trimmed;
    }

    private static IReadOnlyList<string> LoadSeedNames()
    {
        var assembly = typeof(StoreSupplierService).Assembly;
        var resourceName = assembly.GetManifestResourceNames()
            .FirstOrDefault(n => n.EndsWith("suppliers.ashok.json", StringComparison.OrdinalIgnoreCase));

        if (resourceName is null)
            return [];

        using var stream = assembly.GetManifestResourceStream(resourceName);
        if (stream is null)
            return [];

        using var reader = new StreamReader(stream);
        var json = reader.ReadToEnd();
        var names = JsonSerializer.Deserialize<List<string>>(json) ?? [];
        return names
            .Select(NormalizeName)
            .Where(n => n is not null)
            .Cast<string>()
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }
}
