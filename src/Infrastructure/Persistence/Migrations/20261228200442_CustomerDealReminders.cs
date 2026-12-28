using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Supermarket.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CustomerDealReminders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "DealReminderAfternoonSentOn",
                table: "Users",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "DealReminderEveningSentOn",
                table: "Users",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "DealReminderMorningProductId",
                table: "Users",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "DealReminderMorningSentOn",
                table: "Users",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "DealRemindersEnabled",
                table: "Users",
                type: "boolean",
                nullable: false,
                defaultValue: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DealReminderAfternoonSentOn",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DealReminderEveningSentOn",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DealReminderMorningProductId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DealReminderMorningSentOn",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DealRemindersEnabled",
                table: "Users");
        }
    }
}
