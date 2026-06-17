using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WooCommerceStoreConnection : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ExternalStoreCode",
                table: "Stores",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WooCommerceSiteUrl",
                table: "Stores",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "WooCommerceStoreConnections",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    StoreId = table.Column<Guid>(type: "uuid", nullable: false),
                    SiteUrl = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    ConsumerKey = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    ConsumerSecret = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    ExpiryMetaKey = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    LastCatalogSyncUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    LastSyncError = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    LastProductsSynced = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WooCommerceStoreConnections", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WooCommerceStoreConnections_Stores_StoreId",
                        column: x => x.StoreId,
                        principalTable: "Stores",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Stores_ExternalStoreCode",
                table: "Stores",
                column: "ExternalStoreCode");

            migrationBuilder.CreateIndex(
                name: "IX_Products_StoreId_Sku",
                table: "Products",
                columns: new[] { "StoreId", "Sku" },
                unique: true,
                filter: "\"Sku\" IS NOT NULL AND \"Sku\" <> ''");

            migrationBuilder.CreateIndex(
                name: "IX_WooCommerceStoreConnections_StoreId",
                table: "WooCommerceStoreConnections",
                column: "StoreId",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WooCommerceStoreConnections");

            migrationBuilder.DropIndex(
                name: "IX_Stores_ExternalStoreCode",
                table: "Stores");

            migrationBuilder.DropIndex(
                name: "IX_Products_StoreId_Sku",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "ExternalStoreCode",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "WooCommerceSiteUrl",
                table: "Stores");
        }
    }
}
