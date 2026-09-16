using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DeliveryPrefsStoreWallet : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_CustomerWallets_CustomerId",
                table: "CustomerWallets");

            migrationBuilder.AddColumn<string>(
                name: "StoreDeliveryDescription",
                table: "Stores",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DeliveryPreference",
                table: "Orders",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DeliveryPreferenceNote",
                table: "Orders",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "UnavailableCreditAmount",
                table: "Orders",
                type: "numeric(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<Guid>(
                name: "StoreId",
                table: "CustomerWallets",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            // Legacy wallets were global; store-scoped wallets require a valid store per row.
            migrationBuilder.Sql("DELETE FROM \"WalletLedgerEntries\";");
            migrationBuilder.Sql("DELETE FROM \"CustomerWallets\";");

            migrationBuilder.CreateIndex(
                name: "IX_CustomerWallets_CustomerId_StoreId",
                table: "CustomerWallets",
                columns: new[] { "CustomerId", "StoreId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CustomerWallets_StoreId",
                table: "CustomerWallets",
                column: "StoreId");

            migrationBuilder.AddForeignKey(
                name: "FK_CustomerWallets_Stores_StoreId",
                table: "CustomerWallets",
                column: "StoreId",
                principalTable: "Stores",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CustomerWallets_Stores_StoreId",
                table: "CustomerWallets");

            migrationBuilder.DropIndex(
                name: "IX_CustomerWallets_CustomerId_StoreId",
                table: "CustomerWallets");

            migrationBuilder.DropIndex(
                name: "IX_CustomerWallets_StoreId",
                table: "CustomerWallets");

            migrationBuilder.DropColumn(
                name: "StoreDeliveryDescription",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "DeliveryPreference",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "DeliveryPreferenceNote",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "UnavailableCreditAmount",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "StoreId",
                table: "CustomerWallets");

            migrationBuilder.CreateIndex(
                name: "IX_CustomerWallets_CustomerId",
                table: "CustomerWallets",
                column: "CustomerId",
                unique: true);
        }
    }
}
