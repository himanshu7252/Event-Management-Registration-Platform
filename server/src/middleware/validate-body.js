function validateBody(schema, { nested = false } = {}) {
  return (request, response, next) => {
    const result = schema.safeParse(request.body);
    if (result.success) {
      request.body = result.data;
      return next();
    }

    const errors = {};
    for (const issue of result.error.issues) {
      const field = (nested ? issue.path.join('.') : issue.path[0]) || 'body';
      errors[field] ??= field === 'body' ? 'Send only the supported request fields.' : issue.message;
    }
    return response.status(400).json({ message: 'Check the submitted fields.', errors });
  };
}

module.exports = { validateBody };
