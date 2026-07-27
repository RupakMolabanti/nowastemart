using FluentValidation;
using Supermarket.Application.Leads.Models;

namespace Supermarket.Application.Leads.Validation;

public sealed class OwnerJoinLeadRequestValidator : AbstractValidator<OwnerJoinLeadRequest>
{
    public OwnerJoinLeadRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(x => x.Phone).NotEmpty().MaximumLength(40);
        RuleFor(x => x.ShopName).NotEmpty().MaximumLength(160);
        RuleFor(x => x.Location).NotEmpty().MaximumLength(200);
        RuleFor(x => x.State).MaximumLength(40).When(x => !string.IsNullOrWhiteSpace(x.State));
        RuleFor(x => x.Postcode).MaximumLength(12).When(x => !string.IsNullOrWhiteSpace(x.Postcode));
        RuleFor(x => x.Abn).MaximumLength(20).When(x => !string.IsNullOrWhiteSpace(x.Abn));
        RuleFor(x => x.Message).MaximumLength(2000).When(x => !string.IsNullOrWhiteSpace(x.Message));
    }
}