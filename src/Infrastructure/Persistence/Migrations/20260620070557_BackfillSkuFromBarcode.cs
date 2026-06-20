using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class BackfillSkuFromBarcode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE "Products"
                SET "Sku" = "Barcode"
                WHERE ("Sku" IS NULL OR BTRIM("Sku") = '')
                  AND "Barcode" IS NOT NULL AND BTRIM("Barcode") <> '';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
