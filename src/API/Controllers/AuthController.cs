using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Auth.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[EnableRateLimiting("auth")]
public sealed class AuthController : ControllerBase
{
    private readonly IAuthService _authService;

    public AuthController(IAuthService authService) => _authService = authService;

    [AllowAnonymous]
    [HttpPost("register/request-otp")]
    public async Task<IActionResult> RequestRegistrationOtp(
        [FromBody] RequestRegistrationOtpRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _authService.RequestRegistrationOtpAsync(request, cancellationToken);
        var payload = new { status = result.Status, message = result.Message, provider = result.Provider };
        return result.Status == RegistrationOtpStatus.AlreadyRegistered ? Conflict(payload) : Ok(payload);
    }

    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
        => Ok(await _authService.RegisterCustomerAsync(request with { Role = "Customer" }, cancellationToken));

    [AllowAnonymous]
    [HttpPost("register/request-invite")]
    public async Task<IActionResult> RequestRegistrationInvite(
        [FromBody] RequestRegistrationInviteRequest request,
        CancellationToken cancellationToken)
    {
        await _authService.RequestRegistrationInviteAsync(request, cancellationToken);
        return Ok(new { message = "If this email can be registered, a sign-up link has been sent." });
    }

    [AllowAnonymous]
    [HttpGet("register/invite")]
    public async Task<ActionResult<RegistrationInvitePreview>> GetRegistrationInvite(
        [FromQuery] string token,
        CancellationToken cancellationToken)
    {
        var preview = await _authService.GetRegistrationInvitePreviewAsync(token, cancellationToken);
        return preview is null ? NotFound() : Ok(preview);
    }

    [AllowAnonymous]
    [HttpPost("register/complete")]
    public async Task<ActionResult<AuthResponse>> CompleteRegistration(
        [FromBody] CompleteRegistrationRequest request,
        CancellationToken cancellationToken)
        => Ok(await _authService.CompleteRegistrationAsync(request, cancellationToken));

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
        => Ok(await _authService.LoginAsync(request, cancellationToken));

    [AllowAnonymous]
    [HttpPost("google")]
    public async Task<ActionResult<AuthResponse>> GoogleLogin(
        [FromBody] GoogleLoginRequest request,
        CancellationToken cancellationToken)
        => Ok(await _authService.LoginWithGoogleAsync(request, cancellationToken));

    [AllowAnonymous]
    [HttpPost("apple")]
    public async Task<ActionResult<AuthResponse>> AppleLogin(
        [FromBody] AppleLoginRequest request,
        CancellationToken cancellationToken)
        => Ok(await _authService.LoginWithAppleAsync(request, cancellationToken));

    [AllowAnonymous]
    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh([FromBody] RefreshRequest request, CancellationToken cancellationToken)
        => Ok(await _authService.RefreshAsync(request, cancellationToken));

    [AllowAnonymous]
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        await _authService.ForgotPasswordAsync(request, cancellationToken);
        return Ok(new { message = "If the email exists, a reset link has been sent." });
    }

    [AllowAnonymous]
    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        await _authService.ResetPasswordAsync(request, cancellationToken);
        return Ok(new { message = "Password reset successful." });
    }

    [Authorize]
    [DisableRateLimiting]
    [HttpPost("revoke")]
    public async Task<IActionResult> Revoke([FromBody] RefreshRequest request, CancellationToken cancellationToken)
    {
        await _authService.RevokeRefreshTokenAsync(request, cancellationToken);
        return NoContent();
    }

    // Signed-in profile reads must not share the anonymous login/OTP throttle.
    [Authorize]
    [DisableRateLimiting]
    [HttpGet("me")]
    public async Task<ActionResult<CurrentUserDto>> GetMe(
        [FromServices] Supermarket.Application.Common.Interfaces.ICurrentUser currentUser,
        CancellationToken cancellationToken)
        => Ok(await _authService.GetCurrentUserAsync(currentUser.UserId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [DisableRateLimiting]
    [HttpPut("me")]
    public async Task<ActionResult<CurrentUserDto>> UpdateMe(
        [FromBody] UpdateCurrentUserRequest request,
        [FromServices] Supermarket.Application.Common.Interfaces.ICurrentUser currentUser,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _authService.UpdateCurrentUserAsync(currentUser.UserId, request, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [Authorize]
    [DisableRateLimiting]
    [HttpDelete("me")]
    public async Task<IActionResult> DeleteAccount(
        [FromServices] Supermarket.Application.Common.Interfaces.ICurrentUser currentUser,
        CancellationToken cancellationToken)
    {
        await _authService.DeleteAccountAsync(currentUser.UserId, cancellationToken);
        return NoContent();
    }

    [Authorize(Roles = "Owner")]
    [HttpGet("owner-only")]
    public IActionResult OwnerOnly() => Ok(new { message = "Owner access granted" });

    [Authorize(Roles = "Admin")]
    [HttpGet("admin-only")]
    public IActionResult AdminOnly() => Ok(new { message = "Admin access granted" });
}
