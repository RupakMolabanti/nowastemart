using Supermarket.Application.Auth.Models;

namespace Supermarket.Application.Auth.Interfaces;

public interface IAuthService
{
    Task RequestRegistrationInviteAsync(RequestRegistrationInviteRequest request, CancellationToken cancellationToken = default);
    Task<RegistrationInvitePreview?> GetRegistrationInvitePreviewAsync(string token, CancellationToken cancellationToken = default);
    Task<AuthResponse> CompleteRegistrationAsync(CompleteRegistrationRequest request, CancellationToken cancellationToken = default);
    Task<RequestRegistrationOtpResult> RequestRegistrationOtpAsync(RequestRegistrationOtpRequest request, CancellationToken cancellationToken = default);
    Task<AuthResponse> RegisterCustomerAsync(RegisterRequest request, CancellationToken cancellationToken = default);

    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default);
    Task<AuthResponse> LoginWithGoogleAsync(GoogleLoginRequest request, CancellationToken cancellationToken = default);
    Task<AuthResponse> LoginWithAppleAsync(AppleLoginRequest request, CancellationToken cancellationToken = default);
    Task<AuthResponse> RefreshAsync(RefreshRequest request, CancellationToken cancellationToken = default);
    Task RevokeRefreshTokenAsync(RefreshRequest request, CancellationToken cancellationToken = default);
    Task DeleteAccountAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<CurrentUserDto> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<CurrentUserDto> UpdateCurrentUserAsync(
        Guid userId,
        UpdateCurrentUserRequest request,
        CancellationToken cancellationToken = default);

    Task ForgotPasswordAsync(ForgotPasswordRequest request, CancellationToken cancellationToken = default);
    Task ResetPasswordAsync(ResetPasswordRequest request, CancellationToken cancellationToken = default);
}
