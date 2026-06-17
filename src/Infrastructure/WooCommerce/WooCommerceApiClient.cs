using System.Net.Http.Headers;

using System.Text;

using System.Text.Json;

using System.Text.Json.Serialization;

using Microsoft.Extensions.Logging;



namespace Supermarket.Infrastructure.WooCommerce;



public sealed class WooCommerceApiClient

{

    private static readonly JsonSerializerOptions JsonOptions = new()

    {

        PropertyNameCaseInsensitive = true,

        NumberHandling = JsonNumberHandling.AllowReadingFromString

    };



    private readonly HttpClient _http;

    private readonly ILogger<WooCommerceApiClient> _logger;



    public WooCommerceApiClient(HttpClient http, ILogger<WooCommerceApiClient> logger)

    {

        _http = http;

        _logger = logger;

    }



    public async Task<(bool Ok, string Message)> TestAsync(string siteUrl, string consumerKey, string consumerSecret, CancellationToken cancellationToken)

    {

        try

        {

            var products = await FetchProductsPageAsync(siteUrl, consumerKey, consumerSecret, 1, 1, cancellationToken);

            return (true, $"Connected. Sample fetch returned {products.Count} product(s).");

        }

        catch (Exception ex)

        {

            _logger.LogWarning(ex, "WooCommerce test failed for {SiteUrl}", siteUrl);

            return (false, ex.Message);

        }

    }



    internal async Task ProcessProductsPagesAsync(

        string siteUrl,

        string consumerKey,

        string consumerSecret,

        Func<List<WooCommerceProduct>, Task> processPage,

        CancellationToken cancellationToken)

    {

        var page = 1;

        const int perPage = 100;



        while (true)

        {

            var batch = await FetchProductsPageAsync(siteUrl, consumerKey, consumerSecret, page, perPage, cancellationToken);

            if (batch.Count == 0)

                break;



            await processPage(batch);



            if (batch.Count < perPage)

                break;



            page++;

            await Task.Delay(TimeSpan.FromMilliseconds(800), cancellationToken);

        }

    }



    internal async Task ProcessOrdersPagesAsync(

        string siteUrl,

        string consumerKey,

        string consumerSecret,

        DateTime? afterUtc,

        Func<List<WooCommerceOrder>, Task> processPage,

        CancellationToken cancellationToken)

    {

        var page = 1;

        const int perPage = 100;



        while (true)

        {

            var batch = await FetchOrdersPageAsync(siteUrl, consumerKey, consumerSecret, page, perPage, afterUtc, cancellationToken);

            if (batch.Count == 0)

                break;



            await processPage(batch);



            if (batch.Count < perPage)

                break;



            page++;

            await Task.Delay(TimeSpan.FromMilliseconds(800), cancellationToken);

        }

    }



    private async Task<List<WooCommerceProduct>> FetchProductsPageAsync(

        string siteUrl,

        string consumerKey,

        string consumerSecret,

        int page,

        int perPage,

        CancellationToken cancellationToken)

    {

        var baseUrl = NormalizeSiteUrl(siteUrl);

        var url = $"{baseUrl}/wp-json/wc/v3/products?page={page}&per_page={perPage}&status=publish";

        var body = await SendWithRetryAsync(siteUrl, consumerKey, consumerSecret, url, page, "products", cancellationToken);

        return JsonSerializer.Deserialize<List<WooCommerceProduct>>(body, JsonOptions) ?? [];

    }



    private async Task<List<WooCommerceOrder>> FetchOrdersPageAsync(

        string siteUrl,

        string consumerKey,

        string consumerSecret,

        int page,

        int perPage,

        DateTime? afterUtc,

        CancellationToken cancellationToken)

    {

        var baseUrl = NormalizeSiteUrl(siteUrl);

        var url = $"{baseUrl}/wp-json/wc/v3/orders?page={page}&per_page={perPage}&status=completed,processing&orderby=date&order=asc";

        if (afterUtc.HasValue)

            url += $"&after={Uri.EscapeDataString(afterUtc.Value.ToString("o"))}";



        var body = await SendWithRetryAsync(siteUrl, consumerKey, consumerSecret, url, page, "orders", cancellationToken);

        return JsonSerializer.Deserialize<List<WooCommerceOrder>>(body, JsonOptions) ?? [];

    }



    private async Task<string> SendWithRetryAsync(

        string siteUrl,

        string consumerKey,

        string consumerSecret,

        string url,

        int page,

        string resource,

        CancellationToken cancellationToken)

    {

        const int maxAttempts = 6;

        for (var attempt = 1; attempt <= maxAttempts; attempt++)

        {

            using var request = new HttpRequestMessage(HttpMethod.Get, url);

            request.Headers.Authorization = CreateBasicAuth(consumerKey, consumerSecret);



            using var response = await _http.SendAsync(request, cancellationToken);

            var body = await response.Content.ReadAsStringAsync(cancellationToken);



            if (response.IsSuccessStatusCode)

                return body;



            if ((int)response.StatusCode == 429 && attempt < maxAttempts)

            {

                var delay = response.Headers.RetryAfter?.Delta ?? TimeSpan.FromSeconds(Math.Pow(2, attempt));

                _logger.LogWarning(

                    "WooCommerce rate limit (429) for {SiteUrl} {Resource} page {Page}. Retrying in {DelaySeconds}s (attempt {Attempt}/{MaxAttempts}).",

                    siteUrl,

                    resource,

                    page,

                    delay.TotalSeconds,

                    attempt,

                    maxAttempts);

                await Task.Delay(delay, cancellationToken);

                continue;

            }



            throw new InvalidOperationException(FormatApiError(response.StatusCode, body));

        }



        throw new InvalidOperationException("WooCommerce API request failed after retries.");

    }



    private static string FormatApiError(System.Net.HttpStatusCode statusCode, string body)

    {

        if ((int)statusCode == 429)

            return "WooCommerce rate limit reached (429). Wait 1–2 minutes and click Sync again. Large catalogs sync page-by-page with automatic retries.";



        if (body.TrimStart().StartsWith("<", StringComparison.Ordinal))

            return $"WooCommerce API error ({(int)statusCode}). The site returned HTML instead of JSON — check the site URL and REST API keys.";



        return $"WooCommerce API error ({(int)statusCode}): {Trim(body, 500)}";

    }



    private static AuthenticationHeaderValue CreateBasicAuth(string consumerKey, string consumerSecret)

    {

        var token = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{consumerKey}:{consumerSecret}"));

        return new AuthenticationHeaderValue("Basic", token);

    }



    internal static string NormalizeSiteUrl(string siteUrl)

    {

        var trimmed = siteUrl.Trim().TrimEnd('/');

        if (!trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&

            !trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase))

        {

            trimmed = "https://" + trimmed;

        }



        return trimmed;

    }



    internal static string BuildSaleExternalRef(long orderId, long lineItemId) => $"wc:{orderId}:{lineItemId}";



    private static string Trim(string value, int max) =>

        value.Length <= max ? value : value[..max] + "...";

}



internal sealed class WooCommerceProduct
{
    [JsonPropertyName("id")]
    public long Id { get; set; }

    [JsonPropertyName("name")]
    public string? Name { get; set; }

    [JsonPropertyName("sku")]
    public string? Sku { get; set; }

    [JsonPropertyName("price")]
    public string? Price { get; set; }

    [JsonPropertyName("stock_quantity")]
    public int? StockQuantity { get; set; }

    [JsonPropertyName("manage_stock")]
    public bool ManageStock { get; set; }

    [JsonPropertyName("stock_status")]
    public string? StockStatus { get; set; }

    [JsonPropertyName("categories")]
    public List<WooCommerceCategory>? Categories { get; set; }

    [JsonPropertyName("meta_data")]
    public List<WooCommerceMeta>? MetaData { get; set; }

    [JsonPropertyName("attributes")]
    public List<WooCommerceAttribute>? Attributes { get; set; }

    [JsonPropertyName("images")]
    public List<WooCommerceImage>? Images { get; set; }
}



internal sealed class WooCommerceOrder
{
    [JsonPropertyName("id")]
    public long Id { get; set; }

    [JsonPropertyName("status")]
    public string? Status { get; set; }

    [JsonPropertyName("date_created_gmt")]
    public string? DateCreatedGmt { get; set; }

    [JsonPropertyName("line_items")]
    public List<WooCommerceOrderLineItem>? LineItems { get; set; }
}

internal sealed class WooCommerceOrderLineItem
{
    [JsonPropertyName("id")]
    public long Id { get; set; }

    [JsonPropertyName("product_id")]
    public long ProductId { get; set; }

    [JsonPropertyName("sku")]
    public string? Sku { get; set; }

    [JsonPropertyName("quantity")]
    public int Quantity { get; set; }

    [JsonPropertyName("price")]
    public string? Price { get; set; }
}



internal sealed class WooCommerceAttribute

{

    public string? Name { get; set; }

    public List<string>? Options { get; set; }

}



internal sealed class WooCommerceCategory

{

    public string? Name { get; set; }

}



internal sealed class WooCommerceMeta

{

    public string? Key { get; set; }

    public JsonElement Value { get; set; }

}



internal sealed class WooCommerceImage

{

    public string? Src { get; set; }

}


