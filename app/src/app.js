const express = require('express');

const app = express();
const client = require('prom-client');

const register = new client.Registry();

client.collectDefaultMetrics({
  register,
});

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpErrors = new client.Counter({
  name: 'http_errors_total',
  help: 'Total HTTP 5xx errors',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route'],
  buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 5],
  registers: [register],
});

app.use((req, res, next) => {
  if (req.path === '/metrics') {
    return next();
  }

  const end = httpDuration.startTimer();

  res.on('finish', () => {
    const route = req.route?.path
      ? `${req.baseUrl}${req.route.path}`
      : 'unmatched';

    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };

    httpRequests.inc(labels);

    if (res.statusCode >= 500) {
      httpErrors.inc(labels);
    }

    end({
      method: req.method,
      route,
    });
  });

  next();
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

if (process.env.ENABLE_TEST_ERROR_ROUTE === 'true') {
  app.get('/__test/error', (req, res) => {
    res.status(500).json({ error: 'Intentional error for alert testing' });
  });
}

app.get('/', (req, res) => {
  res.json({ message: 'Hello from the CI/CD pipeline!', version: process.env.APP_VERSION || 'dev' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/add/:a/:b', (req, res) => {
  const a = Number(req.params.a);
  const b = Number(req.params.b);
  if (!Number.isInteger(a) || !Number.isInteger(b)) {
    return res.status(400).json({ error: 'a and b must be integers' });
  }
  res.json({ result: a + b });
});

module.exports = app;
