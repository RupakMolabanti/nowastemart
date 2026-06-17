using Npgsql;

var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
{
    Console.Error.WriteLine("Set ConnectionStrings__DefaultConnection.");
    return 1;
}

await using var db = new NpgsqlConnection(connectionString);
await db.OpenAsync();

await using (var addColumn = new NpgsqlCommand(
    """ALTER TABLE "Stores" ADD COLUMN IF NOT EXISTS "LogoUrl" text NULL;""", db))
{
    await addColumn.ExecuteNonQueryAsync();
}

await using (var markHistory = new NpgsqlCommand(
    """
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20260612092559_StoreLogoUrl', '9.0.0')
    ON CONFLICT ("MigrationId") DO NOTHING;
    """, db))
{
    await markHistory.ExecuteNonQueryAsync();
}

Console.WriteLine("LogoUrl column and migration history ensured.");
return 0;
