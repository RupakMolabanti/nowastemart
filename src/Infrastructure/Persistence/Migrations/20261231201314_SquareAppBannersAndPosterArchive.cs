using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SquareAppBannersAndPosterArchive : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GeneratedAppPosters",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    StoreId = table.Column<Guid>(type: "uuid", nullable: false),
                    ImageUrl = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GeneratedAppPosters", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GeneratedAppPosters_Stores_StoreId",
                        column: x => x.StoreId,
                        principalTable: "Stores",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "StoreBannerArchives",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    BannerId = table.Column<Guid>(type: "uuid", nullable: false),
                    StoreId = table.Column<Guid>(type: "uuid", nullable: false),
                    ImageUrl = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    SortOrder = table.Column<int>(type: "integer", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    ProductIdsJson = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: true),
                    BannerCreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ArchivedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StoreBannerArchives", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GeneratedAppPosters_StoreId_CreatedAtUtc",
                table: "GeneratedAppPosters",
                columns: new[] { "StoreId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_StoreBannerArchives_BannerId",
                table: "StoreBannerArchives",
                column: "BannerId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_StoreBannerArchives_StoreId",
                table: "StoreBannerArchives",
                column: "StoreId");

            // Keep a copy of every current banner, then take those banners off the customer app.
            migrationBuilder.Sql(
                """
                INSERT INTO "StoreBannerArchives" (
                    "Id", "BannerId", "StoreId", "ImageUrl", "Title", "SortOrder", "IsActive",
                    "ProductIdsJson", "BannerCreatedAtUtc", "ArchivedAtUtc")
                SELECT
                    gen_random_uuid(),
                    b."Id",
                    b."StoreId",
                    b."ImageUrl",
                    b."Title",
                    b."SortOrder",
                    b."IsActive",
                    (
                        SELECT COALESCE(json_agg(p."ProductId" ORDER BY p."SortOrder")::text, '[]')
                        FROM "StoreBannerProducts" p
                        WHERE p."BannerId" = b."Id"
                    ),
                    b."CreatedAtUtc",
                    NOW()
                FROM "StoreBanners" b;

                UPDATE "StoreBanners"
                SET "IsActive" = FALSE,
                    "UpdatedAtUtc" = NOW()
                WHERE "IsActive" = TRUE;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                UPDATE "StoreBanners" b
                SET "IsActive" = a."IsActive",
                    "UpdatedAtUtc" = NOW()
                FROM "StoreBannerArchives" a
                WHERE a."BannerId" = b."Id";
                """);

            migrationBuilder.DropTable(
                name: "GeneratedAppPosters");

            migrationBuilder.DropTable(
                name: "StoreBannerArchives");
        }
    }
}
