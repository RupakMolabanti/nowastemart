using FluentValidation;
using Supermarket.Application.Analytics.Models;

namespace Supermarket.Application.Analytics.Validation;

public sealed class RestockListSupplierRequestValidator : AbstractValidator<RestockListSupplierRequest>
{
    public RestockListSupplierRequestValidator()
    {
        RuleFor(x => x.Lines).NotEmpty();
        RuleForEach(x => x.Lines).ChildRules(line =>
        {
            line.RuleFor(l => l.ProductId).NotEmpty();
            line.RuleFor(l => l.Quantity).GreaterThan(0);
        });
    }
}
