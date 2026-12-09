const request = require('supertest');
const app = require('../src/app');

// Fake downstream-service responses, so these tests never need the real service.
function downstreamReturns(status, body = {}) {
  jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('app', () => {
  test('GET / returns a message', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('message');
  });

  test('GET /health is ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('GET /add/2/3 returns 5 with facts from the downstream service', async () => {
    downstreamReturns(200, { n: 5, even: false, prime: true });
    const res = await request(app).get('/add/2/3');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ result: 5, even: false, prime: true });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/describe\/5$/),
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  test('GET /add with non-integers is 400 and skips the downstream call', async () => {
    downstreamReturns(200);
    const res = await request(app).get('/add/two/3');
    expect(res.status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('GET /add is 400 when the downstream service rejects the number', async () => {
    downstreamReturns(400, { error: 'out of range' });
    const res = await request(app).get('/add/1/2');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'result is out of range' });
  });

  test('GET /add is 502 when the downstream service fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    downstreamReturns(500);
    const res = await request(app).get('/add/2/3');
    expect(res.status).toBe(502);
  });

  test('GET /add is 502 when the downstream service is unreachable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    const res = await request(app).get('/add/2/3');
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: 'downstream service unavailable' });
  });

  test('unknown route is 404', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
  });
});
