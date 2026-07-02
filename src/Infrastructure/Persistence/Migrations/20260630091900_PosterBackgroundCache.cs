using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PosterBackgroundCache : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PosterBackgroundCaches",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CacheKey = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    OfferType = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    PrimaryColor = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    SecondaryColor = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    BackgroundUrl = table.Column<string>(type: "character varying(2048)", maxLength: 2048, nullable: false),
                    PromptUsed = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ExpiresAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PosterBackgroundCaches", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PosterBackgroundCaches_CacheKey",
                table: "PosterBackgroundCaches",
                column: "CacheKey",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PosterBackgroundCaches_ExpiresAtUtc",
                table: "PosterBackgroundCaches",
                column: "ExpiresAtUtc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PosterBackgroundCaches");
        }
    }
}
