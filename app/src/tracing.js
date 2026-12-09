// Starts OpenTelemetry before the app is loaded
// Load it with: node --require ./src/tracing.js src/server.js

const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');

// Prometheus scrapes and health checks run every few seconds and would bury
// real requests in Jaeger, so they are not traced.
const IGNORED_PATHS = ['/metrics', '/health'];

const sdk = new NodeSDK({
  instrumentations: [
    getNodeAutoInstrumentations({
      // File-system spans are noisy and add nothing for a web app.
      '@opentelemetry/instrumentation-fs': { enabled: false },
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: (req) => IGNORED_PATHS.includes((req.url || '').split('?')[0]),
      },
    }),
  ],
});

sdk.start();

// Spans are sent in batches; flush the last batch before the process exits.
const shutdown = () => {
  sdk.shutdown()
    .catch((err) => console.error('Error shutting down tracing', err))
    .finally(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
