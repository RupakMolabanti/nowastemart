namespace Supermarket.Application.Leads.Models;

public sealed record OwnerJoinLeadRequest(
    string FullName,
    string Email,
    string Phone,
    string ShopName,
    string Location,
    string? State = null,
    string? Postcode = null,
    string? Abn = null,
    string? Message = null,
    string? CompanyWebsite = null);

public sealed record OwnerJoinLeadResponse(string Message);