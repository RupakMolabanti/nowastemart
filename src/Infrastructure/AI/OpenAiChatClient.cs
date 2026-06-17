using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;

namespace Supermarket.Infrastructure.AI;

public sealed class OpenAiChatClient : IAiChatClient
{
    private readonly HttpClient _http;
    private readonly AiProviderOptions _options;

    public OpenAiChatClient(HttpClient http, IOptions<AiProviderOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public async Task<string> GenerateReplyAsync(AiAssistantContext context, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_options.OpenAiApiKey))
            return "AI provider is set to OpenAI but API key is missing. Showing best discounted products instead.";

        var offers = string.Join("\n", context.CandidateOffers.Select(o => $"- {o.ProductName}, {o.Category}, {o.DiscountPercent}% off, price {o.DiscountedPrice}"));
        var prompt = $"User query: {context.UserQuery}\n\nCandidate offers:\n{offers}\n\nNutrition hint: {context.NutritionHint ?? "n/a"}\n\nRespond in 3 short sentences with practical shopping guidance.";

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_options.OpenAiBaseUrl.TrimEnd('/')}/chat/completions");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.OpenAiApiKey);
        request.Content = new StringContent(JsonSerializer.Serialize(new
        {
            model = _options.OpenAiModel,
            messages = new object[]
            {
                new { role = "system", content = "You are a supermarket assistant helping users choose discounted products and nutrition-aware options." },
                new { role = "user", content = prompt }
            },
            temperature = 0.3
        }), Encoding.UTF8, "application/json");

        using var response = await _http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
            return "AI response is temporarily unavailable. Showing best discounted products instead.";

        using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        var content = doc.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString();

        return string.IsNullOrWhiteSpace(content)
            ? "Here are top discounted products for you."
            : content.Trim();
    }
}