using FluentValidation;
using Supermarket.Application.Auth.Models;

namespace Supermarket.Application.Auth.Validation;

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Password)
            .NotEmpty()
            .MinimumLength(8)
            .Matches("[A-Z]").WithMessage("Password must contain at least one uppercase letter.")
            .Matches("[a-z]").WithMessage("Password must contain at least one lowercase letter.")
            .Matches("[0-9]").WithMessage("Password must contain at least one number.");
        RuleFor(x => x.PhoneNumber).MaximumLength(40).When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));
        RuleFor(x => x.Otp)
            .NotEmpty().WithMessage("Enter the verification code sent to your email.")
            .Length(6).WithMessage("Enter the 6-digit verification code.")
            .Matches(@"^\d{6}$").WithMessage("Enter the 6-digit verification code.");
        // Public self-signup is Customer-only. Owners continue to use invite registration.
        RuleFor(x => x.Role)
            .Must(r => string.IsNullOrWhiteSpace(r) || r.Equals("Customer", StringComparison.OrdinalIgnoreCase))
            .WithMessage("Only Customer self-registration is allowed.");
    }
}
