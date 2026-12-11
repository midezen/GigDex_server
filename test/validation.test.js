import assert from "node:assert/strict";
import test from "node:test";
import { isOauStudentEmail } from "../utils/student-email.js";
import {
  HttpError,
  requirePositiveNumber,
  requireText,
} from "../utils/http.js";
import { normalizeSellerProfile } from "../utils/seller-profile.js";

test("OAU email validation accepts campus domains and rejects personal mail", () => {
  assert.equal(isOauStudentEmail("student@oauife.edu.ng"), true);
  assert.equal(isOauStudentEmail("student@student.oauife.edu.ng"), true);
  assert.equal(isOauStudentEmail("student@gmail.com"), false);
});

test("seller profiles normalize separate service and item fields", () => {
  const service = normalizeSellerProfile({
    kind: "service",
    title: "Brand identity",
    category: "Design",
    description:
      "Visual design services for campus founders and student teams.",
    startingPrice: "15000",
    portfolioUrl: "https://example.com/work",
  });
  const items = normalizeSellerProfile({
    kind: "items",
    shopName: "Campus Finds",
    category: "Electronics",
    description:
      "Useful, affordable essentials for student rooms and study spaces.",
    pickupPoint: "OAU Main Gate",
  });

  assert.equal(service.kind, "service");
  assert.equal(service.startingPrice, 15000);
  assert.equal(items.kind, "items");
  assert.equal(items.pickupPoint, "OAU Main Gate");
});

test("shared field validation returns clear client errors", () => {
  assert.equal(requireText("  Ada  ", "Name"), "Ada");
  assert.equal(requirePositiveNumber("2500", "Budget"), 2500);
  assert.throws(() => requireText("", "Name"), HttpError);
  assert.throws(() => requirePositiveNumber(0, "Budget"), HttpError);
});
