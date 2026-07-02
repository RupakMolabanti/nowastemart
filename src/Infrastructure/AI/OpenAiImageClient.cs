using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace Supermarket.Infrastructure.AI;

public sealed class OpenAiImageClient
{
    private readonly HttpClient _http;
    private readonly AiProviderOptions _ai;
    private readonly PosterAiOptions _poster;

    public OpenAiImageClient(HttpClient http, AiProviderOptions ai, PosterAiOptions poster)
    {
        _http = http;
        _ai = ai;
        _poster = poster;
    }

    public async Task<byte[]?> GeneratePngAsync(string prompt, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey))
            return null;

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_ai.OpenAiBaseUrl.TrimEnd('/')}/images/generations");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _ai.OpenAiApiKey);
        request.Content = new StringContent(JsonSerializer.Serialize(new
        {
            model = _poster.ImageModel,
            prompt,
            n = 1,
            size = _poster.ImageSize,
            quality = _poster.ImageQuality,
            response_format = "b64_json"
        }), Encoding.UTF8, "application/json");

        using var response = await _http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
            return null;

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        var b64 = doc.RootElement
            .GetProperty("data")[0]
            .GetProperty("b64_json")
            .GetString();

        if (string.IsNullOrWhiteSpace(b64))
            return null;

        return Convert.FromBase64String(b64);
    }
}
