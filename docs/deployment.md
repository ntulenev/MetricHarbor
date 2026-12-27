# Host configuration

The Compose stacks are synthetic prototypes. Production deployment, capacity measurements, backup recovery and Helm are stage 7 work.

The published application image accepts these environment settings.

| Setting | Purpose |
| --- | --- |
| Database__Connection | Npgsql connection for the current process |
| Identity__Issuer | Exact HTTPS issuer URL including path |
| Identity__Origin | Public HTTPS origin without trailing slash |
| Identity__ClientId | OIDC client ID, default harbor |
| Identity__Secret | Confidential client secret when required by the issuer |
| Identity__Owner | Subject for first portal administrator |
| Identity__Demo | Disabled by default. Only enable against a dedicated seeded synthetic database |

Configure the provider for code flow with PKCE and callback `/signin-oidc`. Keep the kind claim under issuer control and segregate user and service subjects. Supply secrets via deployment secret storage. For local provider testing signing keys are generated at startup. The local browser client is public and uses PKCE. The test issuer runs separately from the .NET host and is absent from the final image.

Run `dotnet MetricHarbor.dll migrate` as the schema owner before starting the application, using the same database name. The container command is `migrate`. Use a separate unprivileged application login. The development grants are in build/local.sql. Give application audit access only for INSERT and SELECT. Preserve data protection keys outside the writable container layer. Tickets are in-process and require sign-in again after a restart. Serve the host on HTTPS with its actual external scheme and authority.

Check /health/live for process health and /health/ready for PostgreSQL and schema compatibility. No automated retention or destructive migrations run on application startup. Keep backups off the database volume. Before a production release, test restoration with all integrations disconnected and compare roles, definition versions, published layouts and aggregate values.
