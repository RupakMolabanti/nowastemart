using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Supermarket.Infrastructure.AI;

public sealed class OpenAiImageClient
{
    private readonly HttpClient _http;
    private readonly AiProviderOptions _ai;
    private readonly PosterAiOptions _poster;
    private readonly ILogger<OpenAiImageClient> _logger;

    public OpenAiImageClient(
        HttpClient http,
        AiProviderOptions ai,
        PosterAiOptions poster,
        ILogger<OpenAiImageClient> logger)
    {
        _http = http;
        _ai = ai;
        _poster = poster;
        _logger = logger;
    }

    public async Task<byte[]?> GenerateBackgroundPngAsync(string prompt, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey))
            return null;

        var model = _poster.ImageModel;
        var size = OpenAiImageModelHelper.NormalizeGenerationSize(model, _poster.ImageSize);
        var quality = OpenAiImageModelHelper.NormalizeGenerationQuality(model, _poster.ImageQuality);

        object payload = OpenAiImageModelHelper.IsGptImageModel(model)
            ? new { model, prompt, n = 1, size, quality }
            : new
            {
                model,
                prompt,
                n = 1,
                size,
                quality,
                response_format = "b64_json"
            };

        return await PostJsonForImageAsync("/images/generations", payload, cancellationToken);
    }

    public Task<byte[]?> GeneratePosterPngAsync(string prompt, CancellationToken cancellationToken = default)
        => GenerateBackgroundPngAsync(prompt, cancellationToken);

    public async Task<byte[]?> GeneratePosterFromProductAsync(
        byte[] imageBytes,
        string? contentType,
        string prompt,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey))
            return null;

        var model = _poster.ImageModel;
        var quality = OpenAiImageModelHelper.NormalizeEditQuality(model, _poster.ImageQuality);
        var size = OpenAiImageModelHelper.NormalizeGenerationSize(model, _poster.ImageSize);

        using var content = new MultipartFormDataContent();
        content.Add(new StringContent(model), "model");
        content.Add(new StringContent(prompt), "prompt");
        content.Add(new StringContent(size), "size");
        content.Add(new StringContent(quality), "quality");

        if (OpenAiImageModelHelper.IsGptImageModel(model))
        {
            // Keep real packaging faithful when the product photo is the edit input.
            content.Add(new StringContent("high"), "input_fidelity");
        }

        var imageContent = new ByteArrayContent(imageBytes);
        imageContent.Headers.ContentType = MediaTypeHeaderValue.Parse(
            string.IsNullOrWhiteSpace(contentType) ? "image/png" : contentType);
        content.Add(imageContent, "image", "product.png");

        return await PostMultipartForImageAsync("/images/edits", content, cancellationToken);
    }

    public async Task<byte[]?> EnhanceProductPhotoAsync(
        byte[] imageBytes,
        string? contentType,
        string? productName,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey))
            return null;

        var model = _poster.ImageModel;
        var prompt = PosterProductEnhancePromptBuilder.Build(productName);
        var quality = OpenAiImageModelHelper.NormalizeEditQuality(model, _poster.ImageQuality);
        // Square hero works best for compositing onto the portrait poster.
        var size = OpenAiImageModelHelper.IsGptImageModel(model) ? "1024x1024" : "1024x1024";

        using var content = new MultipartFormDataContent();
        content.Add(new StringContent(model), "model");
        content.Add(new StringContent(prompt), "prompt");
        content.Add(new StringContent(size), "size");
        content.Add(new StringContent(quality), "quality");

        if (OpenAiImageModelHelper.IsGptImageModel(model))
            content.Add(new StringContent("high"), "input_fidelity");

        var imageContent = new ByteArrayContent(imageBytes);
        imageContent.Headers.ContentType = MediaTypeHeaderValue.Parse(
            string.IsNullOrWhiteSpace(contentType) ? "image/png" : contentType);
        content.Add(imageContent, "image", "product.png");

        return await PostMultipartForImageAsync("/images/edits", content, cancellationToken);
    }

    public async Task<byte[]?> ExtractProductCutoutPngAsync(
        byte[] imageBytes,
        string contentType,
        string? productName,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey) || !_poster.CutoutEnabled)
            return null;

        var model = _poster.CutoutModel;
        var prompt = PosterProductCutoutPromptBuilder.Build(productName);
        var quality = OpenAiImageModelHelper.NormalizeEditQuality(model, _poster.CutoutQuality);

        using var content = new MultipartFormDataContent();
        content.Add(new StringContent(model), "model");
        content.Add(new StringContent(prompt), "prompt");
        content.Add(new StringContent("auto"), "size");
        content.Add(new StringContent(quality), "quality");

        if (OpenAiImageModelHelper.IsGptImageModel(model) && !model.Contains("gpt-image-2", StringComparison.OrdinalIgnoreCase))
            content.Add(new StringContent("transparent"), "background");

        if (model.Contains("gpt-image-1.5", StringComparison.OrdinalIgnoreCase)
            || model.Equals("gpt-image-1", StringComparison.OrdinalIgnoreCase))
        {
            var fidelity = quality is "high" or "auto" ? "high" : "low";
            content.Add(new StringContent(fidelity), "input_fidelity");
        }

        var imageContent = new ByteArrayContent(imageBytes);
        imageContent.Headers.ContentType = MediaTypeHeaderValue.Parse(
            string.IsNullOrWhiteSpace(contentType) ? "image/png" : contentType);
        content.Add(imageContent, "image", "product.png");

        return await PostMultipartForImageAsync("/images/edits", content, cancellationToken);
    }

    private async Task<byte[]?> PostJsonForImageAsync(
        string path,
        object payload,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_ai.OpenAiBaseUrl.TrimEnd('/')}{path}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _ai.OpenAiApiKey);
        request.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

        return await SendForImageBytesAsync(request, cancellationToken);
    }

    private async Task<byte[]?> PostMultipartForImageAsync(
        string path,
        MultipartFormDataContent content,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_ai.OpenAiBaseUrl.TrimEnd('/')}{path}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _ai.OpenAiApiKey);
        request.Content = content;

        return await SendForImageBytesAsync(request, cancellationToken);
    }

    private async Task<byte[]?> SendForImageBytesAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        using var response = await _http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var errorBody = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogWarning(
                "OpenAI image request failed ({Status}): {Body}",
                (int)response.StatusCode,
                Truncate(errorBody, 500));
            return null;
        }

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        if (!doc.RootElement.TryGetProperty("data", out var data) || data.GetArrayLength() == 0)
            return null;

        var first = data[0];
        if (first.TryGetProperty("b64_json", out var b64Element))
        {
            var b64 = b64Element.GetString();
            if (!string.IsNullOrWhiteSpace(b64))
                return Convert.FromBase64String(b64);
        }

        if (first.TryGetProperty("url", out var urlElement))
        {
            var url = urlElement.GetString();
            if (!string.IsNullOrWhiteSpace(url))
            {
                var bytes = await _http.GetByteArrayAsync(url, cancellationToken);
                return bytes.Length > 0 ? bytes : null;
            }
        }

        return null;
    }

    private static string Truncate(string value, int max)
        => value.Length <= max ? value : value[..max];
}
