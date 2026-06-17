namespace Supermarket.Infrastructure.AI;

public sealed class AiProviderOptions
{
    public const string SectionName = "Ai";

    public string Provider { get; set; } = "fallback";
    public string OpenAiApiKey { get; set; } = string.Empty;
    public string OpenAiModel { get; set; } = "gpt-4o-mini";
    public string OpenAiBaseUrl { get; set; } = "https://api.openai.com/v1";
    public string OllamaBaseUrl { get; set; } = "http://localhost:11434";
    public string OllamaModel { get; set; } = "llama3.1";
}