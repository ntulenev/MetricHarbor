FROM node:24-bookworm-slim AS browser
WORKDIR /work
COPY package*.json ./
RUN npm ci
COPY jsconfig.json ./
COPY build/client.mjs build/
COPY client client/
RUN npm run build:client

FROM node:24-bookworm-slim AS identity
WORKDIR /work
COPY --from=browser /work/node_modules/jose node_modules/jose
COPY build/identity.mjs .
ENV CONTAINER=1
USER node
ENTRYPOINT ["node","identity.mjs"]

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /work
COPY NuGet.Config global.json ./
COPY src src
COPY --from=browser /work/src/MetricHarbor/obj/browser src/MetricHarbor/obj/browser
RUN dotnet publish src/MetricHarbor -p:BrowserBuilt=true -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
USER root
RUN mkdir -p /home/app/.aspnet/DataProtection-Keys && chown -R app:app /home/app/.aspnet
USER app
ENTRYPOINT ["dotnet","MetricHarbor.dll"]
