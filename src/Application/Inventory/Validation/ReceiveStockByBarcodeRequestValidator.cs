using FluentValidation;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Inventory.Validation;

public sealed class ReceiveStockByBarcodeRequestValidator : AbstractValidator<ReceiveStockByBarcodeRequest>
{
    public ReceiveStockByBarcodeRequestValidator()
    {
        RuleFor(x => x.StoreId).NotEmpty();
        RuleFor(x => x.Barcode).NotEmpty().MaximumLength(32);
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Sku).MaximumLength(64);
        RuleFor(x => x.StockCode).MaximumLength(32);
        RuleFor(x => x.UnitPrice).GreaterThan(0);
        RuleFor(x => x.UnitCostPrice).GreaterThanOrEqualTo(0);
        RuleFor(x => x.TaxType).IsInEnum();
        RuleFor(x => x.QuantityToAdd).GreaterThan(0);
        RuleFor(x => x.ExpiryDate).GreaterThan(DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)));
        RuleFor(x => x.SupplierName).MaximumLength(200);
        RuleFor(x => x.InvoiceNumber).MaximumLength(100);
    }
}
