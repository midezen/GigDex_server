export function isOauStudentEmail(email) {
  return /^[^\s@]+@(?:student\.)?oauife\.edu\.ng$/i.test(
    String(email ?? "").trim(),
  );
}
