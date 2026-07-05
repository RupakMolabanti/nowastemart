using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class MoveRestockSaveSettingToOwner : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "RestockSaveToDatabaseEnabled",
                table: "Users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.Sql("""
                UPDATE "Users" u
                SET "RestockSaveToDatabaseEnabled" = TRUE
                WHERE EXISTS (
                    SELECT 1
                    FROM "Stores" s
                    WHERE s."OwnerId" = u."Id"
                      AND s."RestockSaveToDatabaseEnabled" = TRUE
                );
                """);

            migrationBuilder.DropColumn(
                name: "RestockSaveToDatabaseEnabled",
                table: "Stores");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "RestockSaveToDatabaseEnabled",
                table: "Stores",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.Sql("""
                UPDATE "Stores" s
                SET "RestockSaveToDatabaseEnabled" = u."RestockSaveToDatabaseEnabled"
                FROM "Users" u
                WHERE s."OwnerId" = u."Id";
                """);

            migrationBuilder.DropColumn(
                name: "RestockSaveToDatabaseEnabled",
                table: "Users");
        }
    }
}
