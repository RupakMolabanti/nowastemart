using FluentValidation;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Validation;

public sealed class SetExpiryBySkuRequestValidator : AbstractValidator<SetExpiryBySkuRequest>
{
    public SetExpiryBySkuRequestValidator()
    {
        RuleFor(x => x.StoreId).NotEmpty();
        RuleFor(x => x.Sku).NotEmpty().MaximumLength(64);
        RuleFor(x => x.ExpiryDate).NotEmpty();
        RuleFor(x => x.LotNumber).MaximumLength(64);
    }
}
