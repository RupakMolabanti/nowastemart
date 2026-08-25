using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class StoreBannerProducts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "StoreBannerProducts",
                columns: table => new
                {
                    BannerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductId = table.Column<Guid>(type: "uuid", nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StoreBannerProducts", x => new { x.BannerId, x.ProductId });
                    table.ForeignKey(
                        name: "FK_StoreBannerProducts_Products_ProductId",
                        column: x => x.ProductId,
                        principalTable: "Products",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_StoreBannerProducts_StoreBanners_BannerId",
                        column: x => x.BannerId,
                        principalTable: "StoreBanners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_StoreBannerProducts_BannerId_SortOrder",
                table: "StoreBannerProducts",
                columns: new[] { "BannerId", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "IX_StoreBannerProducts_ProductId",
                table: "StoreBannerProducts",
                column: "ProductId");

            migrationBuilder.Sql("""
                INSERT INTO "StoreBannerProducts" ("BannerId", "ProductId", "SortOrder")
                SELECT "Id", "ProductId", 0
                FROM "StoreBanners"
                WHERE "ProductId" IS NOT NULL;
                """);

            migrationBuilder.DropColumn(
                name: "ProductId",
                table: "StoreBanners");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ProductId",
                table: "StoreBanners",
                type: "uuid",
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE "StoreBanners" b
                SET "ProductId" = (
                    SELECT bp."ProductId"
                    FROM "StoreBannerProducts" bp
                    WHERE bp."BannerId" = b."Id"
                    ORDER BY bp."SortOrder"
                    LIMIT 1
                );
                """);

            migrationBuilder.DropTable(
                name: "StoreBannerProducts");
        }
    }
}
