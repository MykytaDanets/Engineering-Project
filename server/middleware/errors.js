//unknown /api address
function notFound(_req, res) {
  res.status(404).json({ message: 'Not found' });
}

//always JSON: the client takes an HTML error page for a server that is down
function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Too much data in one request' });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
}

module.exports = { notFound, errorHandler };
