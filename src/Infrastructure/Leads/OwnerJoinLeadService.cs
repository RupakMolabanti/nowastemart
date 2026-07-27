using FluentValidation;
using Microsoft.Extensions.Options;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Leads.Interfaces;
using Supermarket.Application.Leads.Models;
using Supermarket.Domain.Entities;
using Supermarket.Infrastructure.Comms;

namespace Supermarket.Infrastructure.Leads;

public sealed class OwnerJoinLeadService : IOwnerJoinLeadService
{
    private readonly IApplicationDbContext _db;
    private readonly IEmailSender _email;
    private readonly IValidator<OwnerJoinLeadRequest> _validator;
    private readonly SmtpOptions _smtp;

    public OwnerJoinLeadService(
        IApplicationDbContext db,
        IEmailSender email,
        IValidator<OwnerJoinLeadRequest> validator,
        IOptions<SmtpOptions> smtp)
    {
        _db = db;
        _email = email;
        _validator = validator;
        _smtp = smtp.Value;
    }

    public async Task<OwnerJoinLeadResponse> SubmitAsync(
        OwnerJoinLeadRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!string.IsNullOrWhiteSpace(request.CompanyWebsite))
        {
            return new OwnerJoinLeadResponse(
                "Thanks — we received your details and will be in touch soon.");
        }

        await _validator.ValidateAndThrowAsync(request, cancellationToken);

        var lead = new OwnerJoinLead
        {
            FullName = request.FullName.Trim(),
            Email = request.Email.Trim(),
            Phone = request.Phone.Trim(),
            ShopName = request.ShopName.Trim(),
            Location = request.Location.Trim(),
            State = NullIfBlank(request.State),
            Postcode = NullIfBlank(request.Postcode),
            Abn = NullIfBlank(request.Abn),
            Message = NullIfBlank(request.Message),
            Source = "www.nowastemart.com",
            NotifiedByEmail = false
        };

        _db.OwnerJoinLeads.Add(lead);
        await _db.SaveChangesAsync(cancellationToken);

        var notifyTo = string.IsNullOrWhiteSpace(_smtp.ReplyToEmail)
            ? _smtp.FromEmail
            : _smtp.ReplyToEmail;

        if (!string.IsNullOrWhiteSpace(notifyTo))
        {
            var body =
                "New store-owner join request from the marketing site." + Environment.NewLine +
                Environment.NewLine +
                "Name: " + lead.FullName + Environment.NewLine +
                "Email: " + lead.Email + Environment.NewLine +
                "Phone: " + lead.Phone + Environment.NewLine +
                "Shop: " + lead.ShopName + Environment.NewLine +
                "Location: " + lead.Location + Environment.NewLine +
                "State: " + (lead.State ?? "-") + Environment.NewLine +
                "Postcode: " + (lead.Postcode ?? "-") + Environment.NewLine +
                "ABN: " + (lead.Abn ?? "-") + Environment.NewLine +
                Environment.NewLine +
                "Message:" + Environment.NewLine +
                (lead.Message ?? "(none)") + Environment.NewLine +
                Environment.NewLine +
                "Lead id: " + lead.Id;

            var sent = await _email.SendAsync(
                notifyTo,
                "Owner join: " + lead.ShopName,
                body,
                cancellationToken);

            if (sent)
            {
                lead.NotifiedByEmail = true;
                await _db.SaveChangesAsync(cancellationToken);
            }
        }

        return new OwnerJoinLeadResponse(
            "Thanks — we received your details and will be in touch soon.");
    }

    private static string? NullIfBlank(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}