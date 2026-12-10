export type ManagedRole = "admin" | "store_manager" | "user" | "executive";

export const MIN_USER_PASSWORD_LENGTH = 6;

export type NewUserInput = {
  name: string;
  email: string;
  mobile: string;
  password: string;
  role: ManagedRole;
};

const ROLES: ManagedRole[] = ["admin", "store_manager", "user", "executive"];

function isManagedRole(role: unknown): role is ManagedRole {
  return typeof role === "string" && ROLES.some((supportedRole) => supportedRole === role);
}

export function parseNewUserInput(input: unknown): NewUserInput {
  if (!input || typeof input !== "object") throw new Error("Enter the new user's details.");
  const values = input as Record<string, unknown>;
  const name = typeof values["name"] === "string" ? values["name"].trim() : "";
  const email = typeof values["email"] === "string" ? values["email"].trim().toLowerCase() : "";
  const mobile = typeof values["mobile"] === "string" ? values["mobile"].trim() : "";
  const password = typeof values["password"] === "string" ? values["password"] : "";
  const role = values["role"];

  if (!name) throw new Error("Name is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  if (password.length < MIN_USER_PASSWORD_LENGTH)
    throw new Error(`Password must be at least ${MIN_USER_PASSWORD_LENGTH} characters.`);
  if (!isManagedRole(role)) throw new Error("Choose a supported role.");

  return { name, email, mobile, password, role };
}
