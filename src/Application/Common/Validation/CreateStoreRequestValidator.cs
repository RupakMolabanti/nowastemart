using FluentValidation;
using Supermarket.Application.Common.Models;

namespace Supermarket.Application.Common.Validation;

public sealed class CreateStoreRequestValidator : AbstractValidator<CreateStoreRequest>
{
    public CreateStoreRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.StoreCode)
            .NotEmpty()
            .MaximumLength(64)
            .Matches("^[a-z0-9]+(?:-[a-z0-9]+)*$")
            .WithMessage("Store code must be lowercase letters, numbers, and hyphens (e.g. superrmart, parramatta).");
        RuleFor(x => x.City).MaximumLength(100);
        RuleFor(x => x.AddressLine1).MaximumLength(300);
        RuleFor(x => x.PhoneNumber).MaximumLength(32);
        RuleFor(x => x.Description).MaximumLength(2000);
    }
}
