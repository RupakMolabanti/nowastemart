using FluentValidation;
using Supermarket.Application.Auth.Models;

namespace Supermarket.Application.Auth.Validation;

public sealed class RequestRegistrationInviteRequestValidator : AbstractValidator<RequestRegistrationInviteRequest>
{
    public RequestRegistrationInviteRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Role)
            .NotEmpty()
            .Must(r => new[] { "Owner", "Customer" }.Contains(r))
            .WithMessage("Role must be Owner or Customer.");
    }
}
