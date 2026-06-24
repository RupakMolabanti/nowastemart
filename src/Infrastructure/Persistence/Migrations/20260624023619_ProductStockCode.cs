using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProductStockCode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "StockCode",
                table: "Products",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Products_StoreId_StockCode",
                table: "Products",
                columns: new[] { "StoreId", "StockCode" },
                unique: true,
                filter: "\"StockCode\" IS NOT NULL AND \"StockCode\" <> ''");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Products_StoreId_StockCode",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "StockCode",
                table: "Products");
        }
    }
}
