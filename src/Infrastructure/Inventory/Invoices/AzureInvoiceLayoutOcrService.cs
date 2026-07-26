using Azure;
using Azure.AI.DocumentIntelligence;
using Microsoft.Extensions.Options;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public sealed class AzureInvoiceLayoutOcrService : IInvoiceLayoutOcrService
{
    private readonly DocumentIntelligenceOptions _options;

    public AzureInvoiceLayoutOcrService(IOptions<DocumentIntelligenceOptions> options)
        => _options = options.Value;

    public bool IsConfigured => _options.IsConfigured;

    public async Task<InvoiceLayoutOcrRawResult> ExtractTablesAsync(
        Stream documentStream,
        string? fileName,
        CancellationToken cancellationToken = default)
    {
        if (!_options.IsConfigured)
            throw new InvalidOperationException(
                "Invoice image OCR is not configured. Set DocumentIntelligence:Endpoint and DocumentIntelligence:ApiKey.");

        if (documentStream is null || !documentStream.CanRead)
            throw new InvalidOperationException("Document stream is required.");

        // Ensure we can rewind after length checks / SDK read.
        MemoryStream buffer;
        if (documentStream is MemoryStream ms && ms.CanSeek)
        {
            ms.Position = 0;
            buffer = ms;
        }
        else
        {
            buffer = new MemoryStream();
            await documentStream.CopyToAsync(buffer, cancellationToken);
            buffer.Position = 0;
        }

        if (buffer.Length == 0)
            throw new InvalidOperationException("The uploaded file is empty.");

        var client = new DocumentIntelligenceClient(
            new Uri(_options.Endpoint.TrimEnd('/') + "/"),
            new AzureKeyCredential(_options.ApiKey.Trim()));

        var binary = await BinaryData.FromStreamAsync(buffer, cancellationToken);
        Operation<AnalyzeResult> operation = await client.AnalyzeDocumentAsync(
            WaitUntil.Completed,
            "prebuilt-layout",
            binary,
            cancellationToken);

        var analyze = operation.Value;
        var rawText = string.Join('\n', analyze.Pages.SelectMany(p => p.Lines ?? []).Select(l => l.Content));

        var tables = new List<InvoiceLayoutOcrTable>();
        foreach (var table in analyze.Tables ?? [])
        {
            var rowCount = table.RowCount;
            var colCount = table.ColumnCount;
            var grid = Enumerable.Range(0, rowCount)
                .Select(_ => Enumerable.Repeat("", colCount).ToList())
                .ToList();

            foreach (var cell in table.Cells ?? [])
            {
                if (cell.RowIndex < 0 || cell.ColumnIndex < 0 ||
                    cell.RowIndex >= rowCount || cell.ColumnIndex >= colCount)
                    continue;

                var existing = grid[cell.RowIndex][cell.ColumnIndex];
                var content = (cell.Content ?? "").Trim();
                grid[cell.RowIndex][cell.ColumnIndex] = string.IsNullOrEmpty(existing)
                    ? content
                    : $"{existing} {content}".Trim();
            }

            tables.Add(new InvoiceLayoutOcrTable(
                rowCount,
                colCount,
                grid.Select(r => (IReadOnlyList<string>)r).ToList()));
        }

        // Prefer largest table first for UI default.
        tables = tables
            .OrderByDescending(t => t.RowCount * t.ColumnCount)
            .ThenByDescending(t => t.RowCount)
            .ToList();

        if (tables.Count == 0 && !string.IsNullOrWhiteSpace(rawText))
        {
            // Fallback: one faux "table" with a single text column so owner can still abort clearly.
            throw new InvalidOperationException(
                "OCR found text but no table. Try a clearer photo of the product grid, or upload a text PDF.");
        }

        if (tables.Count == 0)
            throw new InvalidOperationException("OCR could not find a product table on this invoice.");

        return new InvoiceLayoutOcrRawResult(rawText, tables);
    }
}
