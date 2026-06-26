using FluentValidation;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Validation;

public sealed class ReceiveStockBatchRequestValidator : AbstractValidator<ReceiveStockBatchRequest>
{
    public ReceiveStockBatchRequestValidator()
    {
        RuleFor(x => x.StoreId).NotEmpty();
        RuleFor(x => x.Lines).NotEmpty().WithMessage("Add at least one product to the restock sheet.");
        RuleFor(x => x.SupplierName).MaximumLength(200);
        RuleFor(x => x.InvoiceNumber).MaximumLength(100);
        RuleForEach(x => x.Lines).ChildRules(line =>
        {
            line.RuleFor(l => l.Barcode).NotEmpty().MaximumLength(32);
            line.RuleFor(l => l.Name).NotEmpty().MaximumLength(200);
            line.RuleFor(l => l.Sku).MaximumLength(64);
            line.RuleFor(l => l.StockCode).MaximumLength(32);
            line.RuleFor(l => l.Category).MaximumLength(120);
            line.RuleFor(l => l.UnitPrice).GreaterThan(0);
            line.RuleFor(l => l.UnitCostPrice).GreaterThanOrEqualTo(0);
            line.RuleFor(l => l.TaxType).IsInEnum();
            line.RuleFor(l => l.QuantityToAdd).GreaterThan(0);
            line.RuleFor(l => l.ExpiryDate).GreaterThan(DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)));
            line.RuleFor(l => l.SupplierName).MaximumLength(200);
        });
    }
}
