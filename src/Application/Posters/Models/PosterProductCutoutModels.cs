namespace Supermarket.Application.Posters.Models;

public sealed class PosterProductCutoutResponse
{
    public string? ImageBase64 { get; set; }
    public bool AiEnabled { get; set; }
    public string? Provider { get; set; }
    public string? Message { get; set; }
}
