import { HttpError, requirePositiveNumber, requireText } from "./http.js";

export function normalizeSellerProfile(input) {
  if (!input || typeof input !== "object") {
    throw new HttpError(400, "Seller profile details are required.");
  }

  const kind = input.kind;
  if (kind === "service") {
    const portfolioUrl =
      typeof input.portfolioUrl === "string" ? input.portfolioUrl.trim() : "";
    if (portfolioUrl) {
      try {
        const url = new URL(portfolioUrl);
        if (url.protocol !== "https:" && url.protocol !== "http:")
          throw new Error();
      } catch {
        throw new HttpError(
          400,
          "Portfolio link must be a valid HTTP or HTTPS URL.",
        );
      }
    }

    return {
      kind,
      title: requireText(input.title, "Service title", { min: 3, max: 140 }),
      category: requireText(input.category, "Service category", { max: 80 }),
      description: requireText(input.description, "Service description", {
        min: 30,
        max: 4000,
      }),
      startingPrice: requirePositiveNumber(
        input.startingPrice,
        "Starting price",
      ),
      portfolioUrl,
    };
  }

  if (kind === "items") {
    return {
      kind,
      shopName: requireText(input.shopName, "Shop name", { min: 2, max: 100 }),
      category: requireText(input.category, "Item category", { max: 80 }),
      description: requireText(input.description, "Shop description", {
        min: 25,
        max: 4000,
      }),
      pickupPoint: requireText(input.pickupPoint, "Pickup area", { max: 180 }),
    };
  }

  throw new HttpError(400, "Seller profile kind must be service or items.");
}
