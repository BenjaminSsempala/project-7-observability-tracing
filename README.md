# Project 7: Advanced observability and distributed tracing

End-to-end observability for the containerized Node.js/Express app from Project 6: OpenTelemetry traces exported to Jaeger, RED metrics scraped by Prometheus, structured JSON logs carrying `trace_id` and `span_id`, and Grafana dashboards and alerts that link latency spikes to traces and logs.

## Repository layout

| Path | Contents |
|---|---|
| `app/` | Instrumented Express app, tests and Dockerfile |
| `otel/` | OpenTelemetry configuration |
| `prometheus/` | `prometheus.yml` and alert rules |
| `grafana/` | Dashboard JSON and provisioning (datasources, dashboards, alerting) |
| `jaeger/` | Jaeger setup |
| `evidence/` | Screenshots and tool version output |
| `report/` | Two-page report: symptom → trace → root cause |

Setup and run instructions will be added as the lab progresses.
