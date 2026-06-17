using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;

namespace Supermarket.Infrastructure.AI;

public sealed class OllamaChatClient : IAiChatClient
{
    private readonly HttpClient _http;
    private readonly AiProviderOptions _options;

    public OllamaChatClient(HttpClient http, IOptions<AiProviderOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public async Task<string> GenerateReplyAsync(AiAssistantContext context, CancellationToken cancellationToken = default)
    {
        var offers = string.Join("\n", context.CandidateOffers.Select(o => $"- {o.ProductName}, {o.Category}, {o.DiscountPercent}% off"));
        var prompt = $"User query: {context.UserQuery}\nCandidate offers:\n{offers}\nNutrition hint: {context.NutritionHint ?? "n/a"}\nRespond in max 3 short sentences.";

        using var response = await _http.PostAsync(
            $"{_options.OllamaBaseUrl.TrimEnd('/')}/api/generate",
            new StringContent(JsonSerializer.Serialize(new
            {
                model = _options.OllamaModel,
                prompt,
                stream = false
            }), Encoding.UTF8, "application/json"),
            cancellationToken);

        if (!response.IsSuccessStatusCode)
            return "Local AI (Ollama) is unavailable. Showing best discounted products instead.";

        using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        var content = doc.RootElement.GetProperty("response").GetString();
        return string.IsNullOrWhiteSpace(content) ? "Here are top discounted products for you." : content.Trim();
    }
}