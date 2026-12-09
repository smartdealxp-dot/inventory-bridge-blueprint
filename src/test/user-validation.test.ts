import { describe, expect, it } from "vitest";
import { parseNewUserInput } from "@/lib/user-validation";

describe("new user validation", () => {
  it("normalizes the sign-in email and trims profile fields", () => {
    expect(
      parseNewUserInput({
        name: "  Riya Shah ",
        email: " RIYA@example.com ",
        mobile: " 9876543210 ",
        password: "a-secure-pass",
        role: "store_manager",
      }),
    ).toEqual({
      name: "Riya Shah",
      email: "riya@example.com",
      mobile: "9876543210",
      password: "a-secure-pass",
      role: "store_manager",
    });
  });

  it("accepts the Executive role for warehouse and reports staff", () => {
    expect(
      parseNewUserInput({
        name: "Warehouse Executive",
        email: "executive@example.com",
        mobile: "",
        password: "a-secure-pass",
        role: "executive",
      }).role,
    ).toBe("executive");
  });

  it("rejects malformed or unsupported account details", () => {
    expect(() => parseNewUserInput({})).toThrow("Name is required.");
    expect(() =>
      parseNewUserInput({
        name: "Riya",
        email: "not-an-email",
        password: "a-secure-pass",
        role: "user",
      }),
    ).toThrow("Enter a valid email address.");
    expect(() =>
      parseNewUserInput({
        name: "Riya",
        email: "riya@example.com",
        password: "short",
        role: "user",
      }),
    ).toThrow("Password must be at least 10 characters.");
    expect(() =>
      parseNewUserInput({
        name: "Riya",
        email: "riya@example.com",
        password: "a-secure-pass",
        role: "supervisor",
      }),
    ).toThrow("Choose a supported role.");
  });
});
