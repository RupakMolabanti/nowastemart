using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InventoryDamageAndOverrides : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DamageNotes",
                table: "Inventory",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsDamaged",
                table: "Inventory",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsManualDiscountOverride",
                table: "Inventory",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DamageNotes",
                table: "Inventory");

            migrationBuilder.DropColumn(
                name: "IsDamaged",
                table: "Inventory");

            migrationBuilder.DropColumn(
                name: "IsManualDiscountOverride",
                table: "Inventory");
        }
    }
}
