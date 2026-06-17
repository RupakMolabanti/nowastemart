FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY ["src/API/Supermarket.Api.csproj", "src/API/"]
COPY ["src/Application/Supermarket.Application.csproj", "src/Application/"]
COPY ["src/Infrastructure/Supermarket.Infrastructure.csproj", "src/Infrastructure/"]
COPY ["src/Domain/Supermarket.Domain.csproj", "src/Domain/"]
RUN dotnet restore "src/API/Supermarket.Api.csproj"

COPY . .
WORKDIR "/src/src/API"
RUN dotnet publish "Supermarket.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Supermarket.Api.dll"]