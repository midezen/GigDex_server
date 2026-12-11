export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

export function requireText(value, field, { min = 1, max = 5000 } = {}) {
  if (typeof value !== "string") {
    throw new HttpError(400, `${field} is required.`);
  }

  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new HttpError(
      400,
      `${field} must be between ${min} and ${max} characters.`,
    );
  }
  return normalized;
}

export function requirePositiveNumber(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new HttpError(400, `${field} must be greater than zero.`);
  }
  return number;
}
