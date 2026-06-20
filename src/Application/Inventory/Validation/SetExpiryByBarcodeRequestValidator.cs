using FluentValidation;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Validation;

public sealed class SetExpiryByBarcodeRequestValidator : AbstractValidator<SetExpiryByBarcodeRequest>
{
    public SetExpiryByBarcodeRequestValidator()
    {
        RuleFor(x => x.StoreId).NotEmpty();
        RuleFor(x => x.Barcode).NotEmpty().MaximumLength(32);
        RuleFor(x => x.ExpiryDate).NotEmpty();
        RuleFor(x => x.LotNumber).MaximumLength(64);
    }
}
