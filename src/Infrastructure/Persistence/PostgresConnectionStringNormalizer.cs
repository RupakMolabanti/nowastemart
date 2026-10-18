using Npgsql;

namespace Supermarket.Infrastructure.Persistence;

public static class PostgresConnectionStringNormalizer
{
    public static string Normalize(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            throw new InvalidOperationException("ConnectionStrings:DefaultConnection is required.");

        var value = raw.Trim().Trim('"').Trim('\'');
        value = value.Replace("\r", string.Empty).Replace("\n", string.Empty);

        if (value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return FromPostgresUri(value);
        }

        // Key=value strings accidentally suffixed with URI query syntax.
        if (value.Contains(';') && value.Contains('?'))
            value = value[..value.IndexOf('?', StringComparison.Ordinal)];

        ValidateKeyValueString(value);
        return value;
    }

    /// <summary>
    /// Keep the API and background jobs from opening enough database connections to stall every request.
    /// </summary>
    public static string LimitPool(string normalized)
    {
        var builder = new NpgsqlConnectionStringBuilder(normalized)
        {
            Timeout = 15,
            CommandTimeout = 30,
            ConnectionIdleLifetime = 60
        };
        if (builder.MaxPoolSize > 15)
            builder.MaxPoolSize = 15;
        return builder.ConnectionString;
    }

    private static string FromPostgresUri(string uriValue)
    {
        var uri = new Uri(uriValue);
        var userInfo = uri.UserInfo.Split(':', 2);
        var username = Uri.UnescapeDataString(userInfo[0]);
        var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
        var database = uri.AbsolutePath.TrimStart('/');
        if (string.IsNullOrWhiteSpace(database))
            database = "nowastemart";

        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = database,
            Username = username,
            Password = password,
            SslMode = SslMode.Require,
            TrustServerCertificate = true
        };

        return builder.ConnectionString;
    }

    private static void ValidateKeyValueString(string value)
    {
        try
        {
            _ = new NpgsqlConnectionStringBuilder(value);
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException(
                "ConnectionStrings:DefaultConnection is not valid Npgsql format. " +
                "Use the Azure Database for PostgreSQL .NET connection string " +
                "(Host=nwm-postgres-prod.postgres.database.azure.com;Database=nowastemart;...). " +
                "Use one line with no quotes.",
                ex);
        }
    }
}
