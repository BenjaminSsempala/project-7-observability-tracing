const app = require('./app');

const port = process.env.PORT || 4000;

app.listen(port, '0.0.0.0', () => {
  console.log(`downstream-service listening on port ${port}`);
});
