using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WooCommerceOrderSync : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "LastOrderSyncError",
                table: "WooCommerceStoreConnections",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "LastOrderSyncUtc",
                table: "WooCommerceStoreConnections",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LastOrdersSynced",
                table: "WooCommerceStoreConnections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "LastSalesImported",
                table: "WooCommerceStoreConnections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ExternalRef",
                table: "SaleEvents",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SaleEvents_StoreId_ExternalRef",
                table: "SaleEvents",
                columns: new[] { "StoreId", "ExternalRef" },
                unique: true,
                filter: "\"ExternalRef\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SaleEvents_StoreId_ExternalRef",
                table: "SaleEvents");

            migrationBuilder.DropColumn(
                name: "LastOrderSyncError",
                table: "WooCommerceStoreConnections");

            migrationBuilder.DropColumn(
                name: "LastOrderSyncUtc",
                table: "WooCommerceStoreConnections");

            migrationBuilder.DropColumn(
                name: "LastOrdersSynced",
                table: "WooCommerceStoreConnections");

            migrationBuilder.DropColumn(
                name: "LastSalesImported",
                table: "WooCommerceStoreConnections");

            migrationBuilder.DropColumn(
                name: "ExternalRef",
                table: "SaleEvents");
        }
    }
}
