# syntax=docker/dockerfile:1
# Build stages run on the machine of the builder. Their output works on every processor,
# so an image for arm64 needs no emulation.
FROM --platform=$BUILDPLATFORM docker.io/library/node:24-bookworm-slim AS client
WORKDIR /src/SIOnline
COPY SIOnline/package.json SIOnline/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY SIOnline/ ./
RUN npm run build-prod

FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src
COPY SI/ SI/
COPY SelfHost/ SelfHost/
RUN dotnet publish SelfHost/SelfHost.csproj -c Release -o /out /p:UseAppHost=false

# No shell, no package manager, not root. "extra" adds ICU: the engine needs Russian culture data.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra
WORKDIR /app
COPY --from=build /out/ ./
COPY --from=client /src/SIOnline/dist/ ./client/dist/
COPY --from=client /src/SIOnline/assets/ ./client/assets/
COPY --from=client /src/SIOnline/LICENSE ./licenses/SIOnline-GPLv3.txt
COPY LICENSE ./licenses/SelfHost-MIT.txt
COPY SI/LICENSE ./licenses/SI-MIT.txt
ENV ClientPath=/app/client/dist \
    DOTNET_EnableDiagnostics=0
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["dotnet", "SelfHost.dll", "--health"]
ENTRYPOINT ["dotnet", "SelfHost.dll"]
