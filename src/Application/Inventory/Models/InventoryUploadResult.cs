namespace Supermarket.Application.Inventory.Models;

public sealed record InventoryUploadResult(int Created, int Updated, int Failed, List<string> Errors);