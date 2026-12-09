const request = require('supertest');

describe('application metrics', () => {
  let app;
  let originalTestRouteSetting;

  beforeEach(() => {
    originalTestRouteSetting = process.env.ENABLE_TEST_ERROR_ROUTE;
    delete process.env.ENABLE_TEST_ERROR_ROUTE;
    jest.resetModules();
    // Stand-in for the downstream service so /add works without it running.
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ even: false, prime: true }),
    });
    app = require('../src/app');
    // The error endpoint exists only in this test process.
    app.get('/test-error', (req, res) => res.status(500).end());
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalTestRouteSetting === undefined) delete process.env.ENABLE_TEST_ERROR_ROUTE;
    else process.env.ENABLE_TEST_ERROR_ROUTE = originalTestRouteSetting;
  });

  test('exposes metrics before any server errors without an error sample', async () => {
    const res = await request(app).get('/metrics');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain/);
    expect(res.text).toMatch(/^# TYPE http_errors_total counter$/m);
    expect(res.text).not.toMatch(/^http_errors_total\{/m);
  });

  test('counts requests by route and status and records duration', async () => {
    await request(app).get('/add/2/3').expect(200);
    await request(app).get('/add/two/3').expect(400);
    await request(app).get('/not-a-route').expect(404);
    const res = await request(app).get('/metrics');

    expect(res.text).toContain('http_requests_total{method="GET",route="/add/:a/:b",status_code="200"} 1');
    expect(res.text).toContain('http_requests_total{method="GET",route="/add/:a/:b",status_code="400"} 1');
    expect(res.text).toContain('http_requests_total{method="GET",route="unmatched",status_code="404"} 1');
    expect(res.text).toContain('http_request_duration_seconds_count{method="GET",route="/add/:a/:b"} 2');
    expect(res.text).not.toMatch(/^http_errors_total\{/m);
  });

  test('counts server errors while retaining their request labels', async () => {
    await request(app).get('/test-error').expect(500);
    const res = await request(app).get('/metrics');

    expect(res.text).toContain('http_errors_total{method="GET",route="/test-error",status_code="500"} 1');
    expect(res.text).toContain('http_requests_total{method="GET",route="/test-error",status_code="500"} 1');
  });

  test('does not count metrics scrapes as application requests', async () => {
    await request(app).get('/metrics').expect(200);
    const res = await request(app).get('/metrics');

    expect(res.text).not.toMatch(/^http_requests_total\{/m);
    expect(res.text).not.toMatch(/^http_request_duration_seconds_count\{/m);
  });

  test('does not expose the alert test endpoint by default', async () => {
    await request(app).get('/__test/error').expect(404);
  });

  test('exposes a controlled server error when explicitly enabled', async () => {
    const previous = process.env.ENABLE_TEST_ERROR_ROUTE;
    try {
      process.env.ENABLE_TEST_ERROR_ROUTE = 'true';
      jest.resetModules();
      const testApp = require('../src/app');

      await request(testApp).get('/__test/error').expect(500);
      const res = await request(testApp).get('/metrics');
      expect(res.text).toContain('http_errors_total{method="GET",route="/__test/error",status_code="500"} 1');
      expect(res.text).toContain('http_requests_total{method="GET",route="/__test/error",status_code="500"} 1');
    } finally {
      if (previous === undefined) delete process.env.ENABLE_TEST_ERROR_ROUTE;
      else process.env.ENABLE_TEST_ERROR_ROUTE = previous;
    }
  });
});
