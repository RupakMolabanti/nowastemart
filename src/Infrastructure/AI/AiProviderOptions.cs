namespace Supermarket.Infrastructure.AI;

public sealed class AiProviderOptions
{
    public const string SectionName = "Ai";

    /// <summary>Shared OpenAI key for poster image generation (not used for customer chat).</summary>
    public string OpenAiApiKey { get; set; } = string.Empty;

    public string OpenAiBaseUrl { get; set; } = "https://api.openai.com/v1";
}
