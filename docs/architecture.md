# Architecture

One .NET 10 host serves local browser assets and Minimal API endpoints. Models depends on the BCL alone. Abstractions and Transport each reference Models. Logic and Persistence each reference Abstractions and Models. The host composes all five. Analyzers targets netstandard2.0 and is referenced only as a compiler extension. Test projects share structural checks.

PostgreSQL is the source of truth. The separate migrate command applies embedded scripts in order inside a transaction with an advisory lock. Deploy the migrations before serving traffic. Readiness compares the schema version with the binary. Liveness does not open a database connection.
