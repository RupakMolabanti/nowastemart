using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class StoreStripeConnect : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "StripeConnectAccountId",
                table: "Stores",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "StripeConnectChargesEnabled",
                table: "Stores",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "StripeConnectDetailsSubmitted",
                table: "Stores",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "StripeConnectPayoutsEnabled",
                table: "Stores",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "StripeConnectUpdatedAtUtc",
                table: "Stores",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Stores_StripeConnectAccountId",
                table: "Stores",
                column: "StripeConnectAccountId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Stores_StripeConnectAccountId",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "StripeConnectAccountId",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "StripeConnectChargesEnabled",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "StripeConnectDetailsSubmitted",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "StripeConnectPayoutsEnabled",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "StripeConnectUpdatedAtUtc",
                table: "Stores");
        }
    }
}
