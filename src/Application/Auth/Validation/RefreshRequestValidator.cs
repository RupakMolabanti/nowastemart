using FluentValidation;
using Supermarket.Application.Auth.Models;

namespace Supermarket.Application.Auth.Validation;

public sealed class RefreshRequestValidator : AbstractValidator<RefreshRequest>
{
    public RefreshRequestValidator()
    {
        RuleFor(x => x.RefreshToken).NotEmpty().MinimumLength(32);
    }
}