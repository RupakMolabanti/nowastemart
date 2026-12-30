namespace Supermarket.Infrastructure.AI;

public sealed class AiProviderOptions
{
    public const string SectionName = "Ai";

    /// <summary>Shared OpenAI key for poster image generation and invoice AI conversion.</summary>
    public string OpenAiApiKey { get; set; } = string.Empty;

    public string OpenAiBaseUrl { get; set; } = "https://api.openai.com/v1";

    /// <summary>Chat model for invoice → mother-format conversion.</summary>
    public string InvoiceModel { get; set; } = "gpt-6-luna";
}
