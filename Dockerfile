FROM node:24-bookworm-slim AS browser
WORKDIR /work
COPY package*.json ./
RUN npm ci
COPY build/client.mjs build/
COPY client client/
RUN npm run build:client

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /work
COPY NuGet.Config global.json ./
COPY src src
COPY --from=browser /work/src/MetricHarbor/obj/browser src/MetricHarbor/obj/browser
RUN dotnet publish src/MetricHarbor -p:BrowserBuilt=true -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
USER app
ENTRYPOINT ["dotnet","MetricHarbor.dll"]
