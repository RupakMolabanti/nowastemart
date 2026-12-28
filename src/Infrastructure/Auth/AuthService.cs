using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Auth.Models;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Customer;

namespace Supermarket.Infrastructure.Auth;

public sealed class AuthService : IAuthService
{
    // Social accounts never use password login; skip expensive PBKDF2 on first sign-in.
    private const string ExternalLoginPasswordMarker = "!ext!";

    private readonly IApplicationDbContext _db;
    private readonly IJwtTokenGenerator _jwt;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IEmailSender _emailSender;
    private readonly IConfiguration _configuration;
    private readonly OidcJwksCache _oidcJwks;
    private readonly ILogger<AuthService> _logger;
    private readonly string _passwordResetBaseUrl;
    private readonly string _registrationBaseUrl;
    private readonly IValidator<RequestRegistrationInviteRequest> _inviteValidator;
    private readonly IValidator<CompleteRegistrationRequest> _completeRegistrationValidator;
    private readonly IValidator<RegisterRequest> _registerValidator;
    private readonly IValidator<LoginRequest> _loginValidator;
    private readonly IValidator<RefreshRequest> _refreshValidator;
    private readonly IValidator<UpdateCurrentUserRequest> _updateCurrentUserValidator;

    public AuthService(
        IApplicationDbContext db,
        IJwtTokenGenerator jwt,
        IPasswordHasher passwordHasher,
        IEmailSender emailSender,
        IConfiguration configuration,
        OidcJwksCache oidcJwks,
        ILogger<AuthService> logger,
        IValidator<RequestRegistrationInviteRequest> inviteValidator,
        IValidator<CompleteRegistrationRequest> completeRegistrationValidator,
        IValidator<RegisterRequest> registerValidator,
        IValidator<LoginRequest> loginValidator,
        IValidator<RefreshRequest> refreshValidator,
        IValidator<UpdateCurrentUserRequest> updateCurrentUserValidator)
    {
        _db = db;
        _jwt = jwt;
        _passwordHasher = passwordHasher;
        _emailSender = emailSender;
        _oidcJwks = oidcJwks;
        _logger = logger;
        _configuration = configuration;
        _passwordResetBaseUrl = configuration["Auth:PasswordResetBaseUrl"] ?? "http://localhost:3000/reset-password";
        _registrationBaseUrl = configuration["Auth:RegistrationBaseUrl"] ?? "http://localhost:3000/register/complete";
        _inviteValidator = inviteValidator;
        _completeRegistrationValidator = completeRegistrationValidator;
        _registerValidator = registerValidator;
        _loginValidator = loginValidator;
        _refreshValidator = refreshValidator;
        _updateCurrentUserValidator = updateCurrentUserValidator;
    }

    public async Task RequestRegistrationInviteAsync(
        RequestRegistrationInviteRequest request,
        CancellationToken cancellationToken = default)
    {
        await _inviteValidator.ValidateAndThrowAsync(request, cancellationToken);

        var email = request.Email.Trim().ToLowerInvariant();

        if (!Enum.TryParse<UserRole>(request.Role, true, out var role))
            throw new InvalidOperationException("Invalid role.");

        if (role is UserRole.Admin)
            throw new InvalidOperationException("Admin registration is not allowed.");

        var alreadyRegistered = await _db.Users.AnyAsync(u => u.Email == email, cancellationToken);
        if (alreadyRegistered)
            return;

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        var tokenHash = _jwt.HashRefreshToken(rawToken);

        var existing = await _db.RegistrationInvites
            .Where(i => i.Email == email && i.UsedAtUtc == null && i.ExpiresAtUtc > DateTime.UtcNow)
            .ToListAsync(cancellationToken);

        foreach (var invite in existing)
            invite.UsedAtUtc = DateTime.UtcNow;

        _db.RegistrationInvites.Add(new RegistrationInvite
        {
            Email = email,
            Role = role,
            TokenHash = tokenHash,
            ExpiresAtUtc = DateTime.UtcNow.AddHours(24)
        });

        await _db.SaveChangesAsync(cancellationToken);

        var link = BuildRegistrationUrl(rawToken);
        var appName = role == UserRole.Owner ? "No Waste Mart Manager" : "NoWasteMart";
        var body =
            $"Complete your {appName} registration using this link:\n{link}\n\n" +
            "This link expires in 24 hours. If you did not request this, you can ignore this email.";

        try
        {
            var sent = await _emailSender.SendAsync(email, $"Complete your {appName} registration", body, cancellationToken);
            if (!sent)
                _logger.LogWarning("Registration invite email was not sent for {Email}.", email);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Registration invite email failed for {Email}.", email);
            // Do not leak SMTP errors. Response remains generic.
        }
    }

    public async Task<RegistrationInvitePreview?> GetRegistrationInvitePreviewAsync(
        string token,
        CancellationToken cancellationToken = default)
    {
        token = (token ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(token))
            return null;

        var tokenHash = _jwt.HashRefreshToken(token);
        var invite = await _db.RegistrationInvites.AsNoTracking()
            .FirstOrDefaultAsync(i => i.TokenHash == tokenHash, cancellationToken);

        if (invite is null || invite.UsedAtUtc is not null || invite.ExpiresAtUtc <= DateTime.UtcNow)
            return null;

        return new RegistrationInvitePreview(invite.Email, invite.Role.ToString(), invite.ExpiresAtUtc);
    }

    public async Task<AuthResponse> CompleteRegistrationAsync(
        CompleteRegistrationRequest request,
        CancellationToken cancellationToken = default)
    {
        await _completeRegistrationValidator.ValidateAndThrowAsync(request, cancellationToken);

        var token = request.Token.Trim();
        var tokenHash = _jwt.HashRefreshToken(token);

        var invite = await _db.RegistrationInvites
            .FirstOrDefaultAsync(i => i.TokenHash == tokenHash, cancellationToken)
            ?? throw new InvalidOperationException("Invalid or expired registration link.");

        if (invite.UsedAtUtc is not null || invite.ExpiresAtUtc <= DateTime.UtcNow)
            throw new InvalidOperationException("Invalid or expired registration link.");

        var exists = await _db.Users.AnyAsync(u => u.Email == invite.Email, cancellationToken);
        if (exists)
            throw new InvalidOperationException("Email is already registered.");

        var user = new User
        {
            Email = invite.Email,
            PasswordHash = _passwordHasher.HashPassword(request.Password),
            FullName = request.FullName.Trim(),
            PhoneNumber = request.PhoneNumber?.Trim(),
            Role = invite.Role,
            IsActive = true
        };

        invite.UsedAtUtc = DateTime.UtcNow;
        _db.Users.Add(user);

        return await IssueTokensAsync(user, null, cancellationToken);
    }

    private const string RegisterOtpPurpose = "CustomerRegister";
    private const string AddPasswordOtpPurpose = "CustomerAddPassword";
    private const string AlreadyRegisteredMessage =
        "An account with this email already exists. Sign in instead, or use Forgot password.";

    public async Task<RequestRegistrationOtpResult> RequestRegistrationOtpAsync(
        RequestRegistrationOtpRequest request,
        CancellationToken cancellationToken = default)
    {
        var email = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email) || email.Length > 256 || !email.Contains('@'))
            throw new InvalidOperationException("Enter a valid email address.");

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email, cancellationToken);
        if (user is not null)
        {
            if (!CanAddPasswordToSocialAccount(user))
                return new RequestRegistrationOtpResult(RegistrationOtpStatus.AlreadyRegistered, AlreadyRegisteredMessage);

            var provider = SocialProviderName(user);
            var linkCode = await CreateEmailOtpAsync(email, AddPasswordOtpPurpose, cancellationToken);
            SendEmailInBackground(
                email,
                "Set up a password for your InfiCart account",
                $"You already have an InfiCart account registered using {provider} sign-in.\n\n" +
                $"If you want to set up a password login as well as {provider} sign-in, enter this code in the app: {linkCode}\n\n" +
                $"It expires in 10 minutes. This adds a password to your existing account; your details stay the same and {provider} sign-in keeps working.\n\n" +
                "If you did not request this, you can ignore this email.",
                "Add-password OTP");

            return new RequestRegistrationOtpResult(
                RegistrationOtpStatus.AddPassword,
                $"You already have an account with {provider} sign-in. We emailed you a code to add a password login to that same account.",
                provider);
        }

        var code = await CreateEmailOtpAsync(email, RegisterOtpPurpose, cancellationToken);
        SendEmailInBackground(
            email,
            "Your InfiCart verification code",
            $"Your InfiCart verification code is {code}.\n\n" +
            "It expires in 10 minutes. If you did not try to create an account, you can ignore this email.",
            "Registration OTP");

        return new RequestRegistrationOtpResult(
            RegistrationOtpStatus.Sent,
            "We sent a verification code to your email.");
    }

    private static bool CanAddPasswordToSocialAccount(User user)
        => user.IsActive
           && user.Role == UserRole.Customer
           && (string.IsNullOrEmpty(user.PasswordHash)
               || user.PasswordHash.StartsWith(ExternalLoginPasswordMarker, StringComparison.Ordinal));

    private static string SocialProviderName(User user)
        => !string.IsNullOrWhiteSpace(user.GoogleSubject) ? "Google"
            : !string.IsNullOrWhiteSpace(user.AppleSubject) ? "Apple"
            : "Google or Apple";

    private async Task<string> CreateEmailOtpAsync(string email, string purpose, CancellationToken cancellationToken)
    {
        var existing = await _db.EmailVerificationOtps
            .Where(o => o.Email == email && o.Purpose == purpose && o.UsedAtUtc == null && o.ExpiresAtUtc > DateTime.UtcNow)
            .ToListAsync(cancellationToken);
        foreach (var old in existing)
            old.UsedAtUtc = DateTime.UtcNow;

        var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
        _db.EmailVerificationOtps.Add(new EmailVerificationOtp
        {
            Email = email,
            Purpose = purpose,
            CodeHash = _jwt.HashRefreshToken(code),
            ExpiresAtUtc = DateTime.UtcNow.AddMinutes(10),
        });
        await _db.SaveChangesAsync(cancellationToken);
        return code;
    }

    private void SendEmailInBackground(string to, string subject, string body, string label)
    {
        // SMTP can take longer than the app's request timeout on a cold API; if the client
        // disconnects, a request-bound send is cancelled and the code never arrives.
        var emailSender = _emailSender;
        var logger = _logger;
        _ = Task.Run(async () =>
        {
            try
            {
                var sent = await emailSender.SendAsync(to, subject, body, CancellationToken.None);
                if (!sent)
                    logger.LogWarning("{Label} email was not sent for {Email}.", label, to);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "{Label} email failed for {Email}.", label, to);
            }
        });
    }

    public async Task<AuthResponse> RegisterCustomerAsync(
        RegisterRequest request,
        CancellationToken cancellationToken = default)
    {
        var email = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
        var existingUser = string.IsNullOrWhiteSpace(email)
            ? null
            : await _db.Users.FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

        if (existingUser is not null)
        {
            if (!CanAddPasswordToSocialAccount(existingUser))
                throw new InvalidOperationException(AlreadyRegisteredMessage);

            // Same account as Google/Apple sign-in: only the password is added; name and phone are kept.
            await _registerValidator.ValidateAndThrowAsync(
                request with { FullName = existingUser.FullName, PhoneNumber = null },
                cancellationToken);
            await ConsumeRegistrationOtpAsync(email, request.Otp!, AddPasswordOtpPurpose, cancellationToken);

            existingUser.PasswordHash = _passwordHasher.HashPassword(request.Password);
            return await IssueTokensAsync(existingUser, null, cancellationToken);
        }

        await _registerValidator.ValidateAndThrowAsync(request, cancellationToken);
        await ConsumeRegistrationOtpAsync(email, request.Otp!, RegisterOtpPurpose, cancellationToken);

        var user = new User
        {
            Email = email,
            PasswordHash = _passwordHasher.HashPassword(request.Password),
            FullName = request.FullName.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
            Role = UserRole.Customer,
            IsActive = true
        };

        _db.Users.Add(user);

        return await IssueTokensAsync(user, null, cancellationToken);
    }

    private async Task ConsumeRegistrationOtpAsync(
        string email,
        string otp,
        string purpose,
        CancellationToken cancellationToken)
    {
        var code = (otp ?? string.Empty).Trim();
        var codeHash = _jwt.HashRefreshToken(code);

        var match = await _db.EmailVerificationOtps
            .Where(o =>
                o.Email == email &&
                o.Purpose == purpose &&
                o.UsedAtUtc == null &&
                o.ExpiresAtUtc > DateTime.UtcNow)
            .OrderByDescending(o => o.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new InvalidOperationException("Invalid or expired verification code. Request a new code.");

        match.AttemptCount += 1;
        if (!string.Equals(match.CodeHash, codeHash, StringComparison.Ordinal))
        {
            await _db.SaveChangesAsync(cancellationToken);
            if (match.AttemptCount >= 5)
            {
                match.UsedAtUtc = DateTime.UtcNow;
                await _db.SaveChangesAsync(cancellationToken);
                throw new InvalidOperationException("Too many incorrect attempts. Request a new verification code.");
            }

            throw new InvalidOperationException("Invalid or expired verification code. Request a new code.");
        }

        match.UsedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        await _loginValidator.ValidateAndThrowAsync(request, cancellationToken);

        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email, cancellationToken)
            ?? throw new UnauthorizedAccessException("Invalid credentials.");

        if (!user.IsActive
            || string.IsNullOrEmpty(user.PasswordHash)
            || user.PasswordHash.StartsWith(ExternalLoginPasswordMarker, StringComparison.Ordinal)
            || !_passwordHasher.VerifyPassword(user.PasswordHash, request.Password))
            throw new UnauthorizedAccessException("Invalid credentials.");

        return await IssueTokensAsync(user, null, cancellationToken);
    }

    public async Task<AuthResponse> LoginWithGoogleAsync(
        GoogleLoginRequest request,
        CancellationToken cancellationToken = default)
    {
        var idToken = (request.IdToken ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(idToken))
            throw new UnauthorizedAccessException("Missing Google ID token.");

        var clientIds = (_configuration["Auth:Google:ClientIds"] ?? string.Empty)
            .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .ToHashSet(StringComparer.Ordinal);

        // Also accept indexed config Auth:Google:ClientIds:0 …
        var section = _configuration.GetSection("Auth:Google:ClientIds");
        foreach (var child in section.GetChildren())
        {
            if (!string.IsNullOrWhiteSpace(child.Value))
                clientIds.Add(child.Value.Trim());
        }

        if (clientIds.Count == 0)
            throw new InvalidOperationException("Google sign-in is not configured.");

        var keys = await _oidcJwks.GetGoogleKeysAsync(cancellationToken);
        var handler = new JwtSecurityTokenHandler();
        ClaimsPrincipal principal;
        try
        {
            principal = handler.ValidateToken(
                idToken,
                new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuers =
                    [
                        "https://accounts.google.com",
                        "accounts.google.com",
                    ],
                    ValidateAudience = true,
                    ValidAudiences = clientIds,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKeys = keys,
                    ClockSkew = TimeSpan.FromMinutes(2),
                },
                out _);
        }
        catch (Exception)
        {
            throw new UnauthorizedAccessException("Invalid Google token.");
        }

        var sub = principal.FindFirst("sub")?.Value
            ?? principal.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        var email = principal.FindFirst("email")?.Value
            ?? principal.FindFirst(ClaimTypes.Email)?.Value;
        var emailVerified = string.Equals(
            principal.FindFirst("email_verified")?.Value,
            "true",
            StringComparison.OrdinalIgnoreCase);
        var name = principal.FindFirst("name")?.Value
            ?? principal.FindFirst(ClaimTypes.Name)?.Value;

        if (string.IsNullOrWhiteSpace(sub) || string.IsNullOrWhiteSpace(email) || !emailVerified)
            throw new UnauthorizedAccessException("Google account email is not verified.");

        email = email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(
            u => u.GoogleSubject == sub || u.Email == email,
            cancellationToken);

        if (user is null)
        {
            user = new User
            {
                Email = email,
                PasswordHash = CreateExternalPasswordMarker(),
                FullName = string.IsNullOrWhiteSpace(name) ? email.Split('@')[0] : name.Trim(),
                GoogleSubject = sub,
                Role = UserRole.Customer,
                IsActive = true
            };
            _db.Users.Add(user);
        }
        else
        {
            if (!user.IsActive)
                throw new UnauthorizedAccessException("Account is disabled.");
            if (user.Role is not UserRole.Customer)
                throw new UnauthorizedAccessException("Google sign-in is only available for customer accounts.");
            if (string.IsNullOrWhiteSpace(user.GoogleSubject))
                user.GoogleSubject = sub;
            else if (!string.Equals(user.GoogleSubject, sub, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("This email is linked to a different Google account.");
        }

        return await IssueTokensAsync(user, null, cancellationToken);
    }

    public async Task<AuthResponse> LoginWithAppleAsync(
        AppleLoginRequest request,
        CancellationToken cancellationToken = default)
    {
        var identityToken = (request.IdentityToken ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(identityToken))
            throw new UnauthorizedAccessException("Missing Apple identity token.");

        var clientIds = (_configuration["Auth:Apple:ClientIds"] ?? string.Empty)
            .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .ToHashSet(StringComparer.Ordinal);

        var section = _configuration.GetSection("Auth:Apple:ClientIds");
        foreach (var child in section.GetChildren())
        {
            if (!string.IsNullOrWhiteSpace(child.Value))
                clientIds.Add(child.Value.Trim());
        }

        if (clientIds.Count == 0)
            clientIds.Add("com.nowastemart.customer");

        var keys = await _oidcJwks.GetAppleKeysAsync(cancellationToken);
        var handler = new JwtSecurityTokenHandler();
        ClaimsPrincipal principal;
        try
        {
            principal = handler.ValidateToken(
                identityToken,
                new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = "https://appleid.apple.com",
                    ValidateAudience = true,
                    ValidAudiences = clientIds,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKeys = keys,
                    ClockSkew = TimeSpan.FromMinutes(2),
                },
                out _);
        }
        catch (Exception)
        {
            throw new UnauthorizedAccessException("Invalid Apple token.");
        }

        var sub = principal.FindFirst("sub")?.Value
            ?? principal.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        // Email is only in the JWT / credential on the first authorization.
        var email = principal.FindFirst("email")?.Value;
        if (string.IsNullOrWhiteSpace(email) && !string.IsNullOrWhiteSpace(request.Email))
            email = request.Email;
        if (string.IsNullOrWhiteSpace(sub))
            throw new UnauthorizedAccessException("Apple token is missing the subject.");

        User? user = await _db.Users.FirstOrDefaultAsync(u => u.AppleSubject == sub, cancellationToken);

        if (user is null && !string.IsNullOrWhiteSpace(email))
        {
            email = email.Trim().ToLowerInvariant();
            user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email, cancellationToken);
        }

        if (user is null)
        {
            // Apple omits email on later sign-ins. Keep Sign in with Apple working by
            // creating a stable unique placeholder tied to the Apple subject.
            if (string.IsNullOrWhiteSpace(email))
                email = $"apple.{SanitizeAppleSubject(sub)}@appleid.local";

            email = email.Trim().ToLowerInvariant();
            var displayName = string.IsNullOrWhiteSpace(request.FullName)
                ? (email.EndsWith("@appleid.local", StringComparison.Ordinal) || email.EndsWith("@privaterelay.appleid.com", StringComparison.Ordinal)
                    ? "Apple User"
                    : email.Split('@')[0])
                : request.FullName.Trim();

            user = new User
            {
                Email = email,
                PasswordHash = CreateExternalPasswordMarker(),
                FullName = displayName,
                AppleSubject = sub,
                Role = UserRole.Customer,
                IsActive = true
            };
            _db.Users.Add(user);
        }
        else
        {
            if (!user.IsActive)
                throw new UnauthorizedAccessException("Account is disabled.");
            if (user.Role is not UserRole.Customer)
                throw new UnauthorizedAccessException("Apple sign-in is only available for customer accounts.");
            if (string.IsNullOrWhiteSpace(user.AppleSubject))
                user.AppleSubject = sub;
            else if (!string.Equals(user.AppleSubject, sub, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("This email is linked to a different Apple account.");
            if (!string.IsNullOrWhiteSpace(request.FullName)
                && (string.IsNullOrWhiteSpace(user.FullName)
                    || string.Equals(user.FullName, "Apple User", StringComparison.OrdinalIgnoreCase)
                    || user.FullName == user.Email.Split('@')[0]))
            {
                user.FullName = request.FullName.Trim();
            }

            if (user.Email.EndsWith("@appleid.local", StringComparison.OrdinalIgnoreCase)
                && !string.IsNullOrWhiteSpace(email))
            {
                var realEmail = email.Trim().ToLowerInvariant();
                if (!realEmail.EndsWith("@appleid.local", StringComparison.OrdinalIgnoreCase))
                {
                    var taken = await _db.Users.AnyAsync(
                        u => u.Id != user.Id && u.Email == realEmail,
                        cancellationToken);
                    if (!taken)
                        user.Email = realEmail;
                }
            }
        }

        return await IssueTokensAsync(user, null, cancellationToken);
    }

    public async Task<AuthResponse> RefreshAsync(RefreshRequest request, CancellationToken cancellationToken = default)
    {
        await _refreshValidator.ValidateAndThrowAsync(request, cancellationToken);

        var hash = _jwt.HashRefreshToken(request.RefreshToken);
        var stored = await _db.RefreshTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash, cancellationToken)
            ?? throw new UnauthorizedAccessException("Invalid refresh token.");

        if (stored.RevokedAtUtc is not null || stored.ExpiresAtUtc <= DateTime.UtcNow)
            throw new UnauthorizedAccessException("Refresh token is expired or revoked.");

        return await IssueTokensAsync(stored.User, stored, cancellationToken);
    }

    public async Task RevokeRefreshTokenAsync(RefreshRequest request, CancellationToken cancellationToken = default)
    {
        await _refreshValidator.ValidateAndThrowAsync(request, cancellationToken);

        var hash = _jwt.HashRefreshToken(request.RefreshToken);
        var stored = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, cancellationToken);
        if (stored is null)
            return;

        stored.RevokedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task DeleteAccountAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new InvalidOperationException("Account not found.");

        if (user.Role is UserRole.Admin)
            throw new InvalidOperationException("Admin accounts cannot be deleted from the app.");

        if (user.Role is UserRole.Owner)
        {
            var ownsStores = await _db.Stores.AnyAsync(s => s.OwnerId == user.Id, cancellationToken);
            if (ownsStores)
                throw new InvalidOperationException("Owner accounts with stores cannot be deleted from the customer app.");
        }

        var refreshTokens = await _db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var token in refreshTokens)
            token.RevokedAtUtc = DateTime.UtcNow;

        var resetTokens = await _db.PasswordResetTokens
            .Where(t => t.UserId == user.Id && t.UsedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var token in resetTokens)
            token.UsedAtUtc = DateTime.UtcNow;

        var wishlist = await _db.WishlistItems
            .Where(w => w.CustomerId == user.Id)
            .ToListAsync(cancellationToken);
        _db.WishlistItems.RemoveRange(wishlist);

        var shoppingList = await _db.ShoppingListItems
            .Where(i => i.CustomerId == user.Id)
            .ToListAsync(cancellationToken);
        _db.ShoppingListItems.RemoveRange(shoppingList);

        var carts = await _db.Carts
            .Include(c => c.Items)
            .Where(c => c.CustomerId == user.Id)
            .ToListAsync(cancellationToken);
        foreach (var cart in carts)
        {
            _db.CartItems.RemoveRange(cart.Items);
            _db.Carts.Remove(cart);
        }

        user.IsActive = false;
        user.FullName = "Deleted User";
        user.PhoneNumber = null;
        user.PasswordHash = _passwordHasher.HashPassword(Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
        user.Email = $"deleted-{user.Id:N}@deleted.local";

        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<CurrentUserDto> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Account not found.");

        return MapCurrentUser(user);
    }

    public async Task<CurrentUserDto> UpdateCurrentUserAsync(
        Guid userId,
        UpdateCurrentUserRequest request,
        CancellationToken cancellationToken = default)
    {
        await _updateCurrentUserValidator.ValidateAndThrowAsync(request, cancellationToken);

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Account not found.");

        if (user.Role is not UserRole.Customer)
            throw new InvalidOperationException("Only customer accounts can be updated from the app.");

        var phone = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        if (phone is not null && !CustomerAddressService.IsValidPhone(phone))
            throw new InvalidOperationException("Enter a valid phone number (e.g. 04XX XXX XXX or +61…).");

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = phone;

        // Apple may omit email after the first authorization. Let those users set a real email once.
        if (!string.IsNullOrWhiteSpace(request.Email)
            && user.Email.EndsWith("@appleid.local", StringComparison.OrdinalIgnoreCase))
        {
            var nextEmail = request.Email.Trim().ToLowerInvariant();
            if (nextEmail.EndsWith("@appleid.local", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Enter a real email address.");

            var taken = await _db.Users.AnyAsync(
                u => u.Id != user.Id && u.Email == nextEmail,
                cancellationToken);
            if (taken)
                throw new InvalidOperationException("That email is already used by another account.");

            user.Email = nextEmail;
        }

        await _db.SaveChangesAsync(cancellationToken);

        return MapCurrentUser(user);
    }

    private static CurrentUserDto MapCurrentUser(User user) =>
        new(user.Id, user.FullName, user.Email, user.PhoneNumber, user.Role.ToString(), user.DealRemindersEnabled);

    private static string SanitizeAppleSubject(string sub)
    {
        var chars = sub.Where(static c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' or '_').ToArray();
        var cleaned = new string(chars);
        if (!string.IsNullOrWhiteSpace(cleaned))
            return cleaned.Length <= 64 ? cleaned : cleaned[..64];
        return Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(sub)))[..32];
    }

    public async Task ForgotPasswordAsync(ForgotPasswordRequest request, CancellationToken cancellationToken = default)
    {
        var email = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email))
            return;

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email && u.IsActive, cancellationToken);
        if (user is null)
            return;

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        var tokenHash = _jwt.HashRefreshToken(rawToken);

        var existing = await _db.PasswordResetTokens
            .Where(t => t.UserId == user.Id && t.UsedAtUtc == null && t.ExpiresAtUtc > DateTime.UtcNow)
            .ToListAsync(cancellationToken);

        foreach (var token in existing)
            token.UsedAtUtc = DateTime.UtcNow;

        _db.PasswordResetTokens.Add(new PasswordResetToken
        {
            UserId = user.Id,
            TokenHash = tokenHash,
            ExpiresAtUtc = DateTime.UtcNow.AddMinutes(30)
        });

        await _db.SaveChangesAsync(cancellationToken);

        var link = BuildPasswordResetUrl(rawToken);
        var body = "Use this link to reset your password:\n" + link + "\n\nThis link expires in 30 minutes.";

        try
        {
            var sent = await _emailSender.SendAsync(user.Email, "Reset your password", body, cancellationToken);
            if (!sent)
                _logger.LogWarning("Password reset email was not sent for {Email}.", user.Email);
        }
        catch (Exception ex)
        {
            // Do not leak SMTP errors to caller. Forgot password remains generic.
            _logger.LogError(ex, "Password reset email failed for {Email}.", user.Email);
        }
    }

    public async Task ResetPasswordAsync(ResetPasswordRequest request, CancellationToken cancellationToken = default)
    {
        var token = (request.Token ?? string.Empty).Trim();
        var newPassword = request.NewPassword ?? string.Empty;

        if (string.IsNullOrWhiteSpace(token))
            throw new InvalidOperationException("Reset token is required.");

        if (newPassword.Length < 8)
            throw new InvalidOperationException("Password must be at least 8 characters.");

        var tokenHash = _jwt.HashRefreshToken(token);
        var reset = await _db.PasswordResetTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == tokenHash, cancellationToken)
            ?? throw new InvalidOperationException("Invalid or expired reset token.");

        if (reset.UsedAtUtc is not null || reset.ExpiresAtUtc <= DateTime.UtcNow)
            throw new InvalidOperationException("Invalid or expired reset token.");

        reset.User.PasswordHash = _passwordHasher.HashPassword(newPassword);
        reset.UsedAtUtc = DateTime.UtcNow;

        var refreshTokens = await _db.RefreshTokens
            .Where(t => t.UserId == reset.UserId && t.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var t in refreshTokens)
            t.RevokedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
    }

    private string BuildRegistrationUrl(string rawToken)
    {
        if (_registrationBaseUrl.Contains("{token}", StringComparison.OrdinalIgnoreCase))
            return _registrationBaseUrl.Replace("{token}", Uri.EscapeDataString(rawToken), StringComparison.OrdinalIgnoreCase);

        var separator = _registrationBaseUrl.Contains('?') ? '&' : '?';
        return _registrationBaseUrl + separator + "token=" + Uri.EscapeDataString(rawToken);
    }

    private string BuildPasswordResetUrl(string rawToken)
    {
        if (_passwordResetBaseUrl.Contains("{token}", StringComparison.OrdinalIgnoreCase))
            return _passwordResetBaseUrl.Replace("{token}", Uri.EscapeDataString(rawToken), StringComparison.OrdinalIgnoreCase);

        var separator = _passwordResetBaseUrl.Contains('?') ? '&' : '?';
        return _passwordResetBaseUrl + separator + "token=" + Uri.EscapeDataString(rawToken);
    }

    private static string CreateExternalPasswordMarker()
        => ExternalLoginPasswordMarker + Guid.NewGuid().ToString("N");

    private async Task<AuthResponse> IssueTokensAsync(User user, RefreshToken? previousToken, CancellationToken cancellationToken)
    {
        var (accessToken, accessExp) = _jwt.GenerateAccessToken(user);
        var (refreshTokenRaw, refreshTokenHash, refreshExp) = _jwt.GenerateRefreshToken();

        if (previousToken is not null)
        {
            previousToken.RevokedAtUtc = DateTime.UtcNow;
            previousToken.ReplacedByTokenHash = refreshTokenHash;
        }

        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = refreshTokenHash,
            ExpiresAtUtc = refreshExp
        });

        await _db.SaveChangesAsync(cancellationToken);

        return new AuthResponse(
            accessToken,
            accessExp,
            refreshTokenRaw,
            refreshExp,
            user.Id,
            user.Email,
            user.Role.ToString());
    }
}
