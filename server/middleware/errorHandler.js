function errorHandler(err, req, res, next) {
  // Handle malformed JSON request bodies
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'Invalid JSON payload.',
    });
  }

  // PostgreSQL unique violation
  if (err.code === '23505') {
    return res.status(409).json({
      message: 'A record with these details already exists.',
    });
  }

  // PostgreSQL check constraint violation
  if (err.code === '23514') {
    return res.status(400).json({
      message: 'One or more values violate validation rules.',
    });
  }

  // PostgreSQL invalid input syntax (e.g., invalid date or integer)
  if (err.code === '22P02' || err.code === '22007') {
    return res.status(400).json({
      message: 'Invalid input format.',
    });
  }

  console.error('Unhandled server error:', err);
  return res.status(err.status || 500).json({
    message: err.status ? err.message : 'Something went wrong on the server.',
  });
}

module.exports = errorHandler;
