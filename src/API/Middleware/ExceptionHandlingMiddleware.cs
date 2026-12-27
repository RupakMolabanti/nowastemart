using System.Net;
using System.Text.Json;
using AppValidationException = Supermarket.Application.Common.Exceptions.ValidationException;
using FluentValidationException = FluentValidation.ValidationException;
using Supermarket.Application.Common.Exceptions;

namespace Supermarket.Api.Middleware;

public sealed class ExceptionHandlingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionHandlingMiddleware> _logger;

    public ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception ex)
        {
            if (IsClientError(ex))
                _logger.LogInformation("Request rejected: {ExceptionType}: {Message}", ex.GetType().Name, ex.Message);
            else
                _logger.LogError(ex, "Unhandled exception");
            await WriteProblemAsync(context, ex);
        }
    }

    private static bool IsClientError(Exception exception) => exception is AppValidationException
        or FluentValidationException
        or NotFoundException
        or UnauthorizedAccessException
        or InvalidOperationException;

    private static async Task WriteProblemAsync(HttpContext context, Exception exception)
    {
        var (status, title, errors) = exception switch
        {
            AppValidationException ve => (HttpStatusCode.BadRequest, "Validation failed", ve.Errors),
            FluentValidationException fve => (
                HttpStatusCode.BadRequest,
                "Validation failed",
                fve.Errors
                    .GroupBy(e => e.PropertyName)
                    .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).ToArray())),
            NotFoundException => (HttpStatusCode.NotFound, exception.Message, null),
            UnauthorizedAccessException => (HttpStatusCode.Unauthorized, exception.Message, null),
            InvalidOperationException => (HttpStatusCode.BadRequest, exception.Message, null),
            _ => (HttpStatusCode.InternalServerError, "An unexpected error occurred.", null)
        };

        context.Response.ContentType = "application/json";
        context.Response.StatusCode = (int)status;

        var payload = new
        {
            title,
            message = title,
            detail = status == HttpStatusCode.InternalServerError
                ? $"{exception.GetType().Name}: {exception.Message}"
                : null,
            status = (int)status,
            errors
        };
        await context.Response.WriteAsync(JsonSerializer.Serialize(payload));
    }
}