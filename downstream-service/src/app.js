const express = require('express');

const app = express();

// Don't advertise the framework in every response.
app.disable('x-powered-by');

// Largest number accepted. Checking for primes is a loop up to sqrt(n), so an
// unbounded input would let a caller keep the CPU busy.
const MAX_N = 1e12;

function isPrime(n) {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false;
  }
  return true;
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/describe/:n', (req, res) => {
  const n = Number(req.params.n);
  if (!Number.isSafeInteger(n) || Math.abs(n) > MAX_N) {
    return res.status(400).json({ error: `n must be an integer between -${MAX_N} and ${MAX_N}` });
  }
  res.json({ n, even: n % 2 === 0, prime: isPrime(n) });
});

module.exports = app;
