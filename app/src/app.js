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

// Base URL of the downstream service; compose sets it to http://downstream-service:4000.
const DOWNSTREAM_URL = process.env.DOWNSTREAM_URL || 'http://localhost:4000';
// Give up on the downstream call after this long instead of hanging the request.
const DOWNSTREAM_TIMEOUT_MS = 2000;

app.get('/add/:a/:b', async (req, res) => {
  const a = Number(req.params.a);
  const b = Number(req.params.b);
  if (!Number.isInteger(a) || !Number.isInteger(b)) {
    return res.status(400).json({ error: 'a and b must be integers' });
  }
  const result = a + b;
  try {
    const response = await fetch(`${DOWNSTREAM_URL}/describe/${result}`, {
      signal: AbortSignal.timeout(DOWNSTREAM_TIMEOUT_MS),
    });
    if (response.status === 400) {
      // The downstream service rejected the number: the user's input is the problem.
      return res.status(400).json({ error: 'result is out of range' });
    }
    if (!response.ok) {
      throw new Error(`downstream-service returned ${response.status}`);
    }
    const facts = await response.json();
    res.json({ result, even: facts.even, prime: facts.prime });
  } catch (err) {
    // Downstream down, slow or failing: report a bad gateway (counts as a 5xx error).
    console.error(`downstream call failed: ${err.message}`);
    res.status(502).json({ error: 'downstream service unavailable' });
  }
});

module.exports = app;
