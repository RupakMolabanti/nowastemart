using FluentValidation;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Validation;

public sealed class ImportBuyHistoryBatchRequestValidator : AbstractValidator<ImportBuyHistoryBatchRequest>
{
    public ImportBuyHistoryBatchRequestValidator()
    {
        RuleFor(x => x.Lines).NotEmpty().WithMessage("Add at least one buy-history line.");
        RuleFor(x => x.SupplierName).MaximumLength(200);
        RuleFor(x => x.InvoiceNumber).MaximumLength(100);
        RuleFor(x => x.OwnerEmail).MaximumLength(320);
        RuleFor(x => x)
            .Must(x => x.StoreId.HasValue || !string.IsNullOrWhiteSpace(x.OwnerEmail))
            .WithMessage("Provide StoreId or OwnerEmail.");

        RuleForEach(x => x.Lines).ChildRules(line =>
        {
            line.RuleFor(l => l.Name).NotEmpty().MaximumLength(200);
            line.RuleFor(l => l.Barcode).MaximumLength(32);
            line.RuleFor(l => l.Sku).MaximumLength(64);
            line.RuleFor(l => l.StockCode).MaximumLength(32);
            line.RuleFor(l => l.Category).MaximumLength(120);
            line.RuleFor(l => l.UnitCostPrice).GreaterThanOrEqualTo(0);
            line.RuleFor(l => l.UnitPrice).GreaterThan(0).When(l => l.UnitPrice.HasValue);
            line.RuleFor(l => l.TaxType).IsInEnum();
            line.RuleFor(l => l.Quantity).GreaterThan(0);
            line.RuleFor(l => l.SupplierName).MaximumLength(200);
            line.RuleFor(l => l)
                .Must(l => l.ProductId.HasValue
                    || !string.IsNullOrWhiteSpace(l.Barcode)
                    || l.CreateIfMissing)
                .WithMessage("Provide ProductId, Barcode, or CreateIfMissing for each line.");
        });
    }
}