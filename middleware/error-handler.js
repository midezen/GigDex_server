export function notFoundHandler(_req, res) {
  res.status(404).json({ error: "Route not found." });
}

export function errorHandler(error, _req, res, _next) {
  if (error.name === "MulterError") {
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Image must be 8 MB or smaller."
        : error.message;
    res.status(400).json({ error: message });
    return;
  }

  if (error.name === "ValidationError") {
    res.status(400).json({ error: error.message });
    return;
  }

  if (error.code === 11000) {
    if (error.keyPattern?.email || error.keyValue?.email) {
      res
        .status(409)
        .json({
          error: "An account with this email already exists. Log in instead.",
        });
      return;
    }

    res
      .status(409)
      .json({ error: "A record with those details already exists." });
    return;
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  res
    .status(status)
    .json({ error: status >= 500 ? "Something went wrong." : error.message });
}
