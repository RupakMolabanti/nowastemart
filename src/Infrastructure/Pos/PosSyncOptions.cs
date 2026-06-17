namespace Supermarket.Infrastructure.Pos;

public sealed class PosSyncOptions
{
    public const string SectionName = "PosSync";

    public string InboxDirectory { get; set; } = "C:/SupermarketMarketplace/pos-inbox";
}