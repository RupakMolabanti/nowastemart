using System.Text;
using UglyToad.PdfPig;
using UglyToad.PdfPig.Content;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public static class PdfInvoiceTextExtractor
{
    public static string ExtractText(Stream pdfStream)
    {
        using var document = PdfDocument.Open(pdfStream);
        var sb = new StringBuilder();

        var pageNumber = 0;
        foreach (Page page in document.GetPages())
        {
            pageNumber++;
            sb.AppendLine($"[[page {pageNumber}]]");
            var words = page.GetWords().ToList();
            if (words.Count == 0)
            {
                if (!string.IsNullOrWhiteSpace(page.Text))
                    sb.AppendLine(page.Text);
                continue;
            }

            // Group words into visual rows by Y (Bottom), then left-to-right.
            var rows = words
                .GroupBy(w => Math.Round(w.BoundingBox.Bottom, 0))
                .OrderByDescending(g => g.Key)
                .Select(g => string.Join(
                    ' ',
                    g.OrderBy(w => w.BoundingBox.Left).Select(w => w.Text)))
                .Where(line => !string.IsNullOrWhiteSpace(line));

            foreach (var row in rows)
                sb.AppendLine(row);

            sb.AppendLine();
        }

        return sb.ToString();
    }
}
