const COMMON_WEAK_PASSWORDS = new Set([
  "password1234",
  "admin1234567",
  "anmolsandesh",
  "123456789012",
  "qwertyuiop12",
]);

export interface BootstrapInputValidation {
  ok: boolean;
  authMode?: "password" | "google";
  message?: string;
  normalizedEmail?: string;
  name?: string;
}

export function validateAdminBootstrapInput(params: {
  confirmFlag?: string;
  authMode?: string;
  allowedEmail?: string;
  name?: string;
  email?: string;
  password?: string;
}): BootstrapInputValidation {
  if (params.confirmFlag?.trim() !== "CREATE_INITIAL_SUPER_ADMIN") {
    return {
      ok: false,
      message:
        'Explicit setup authorization missing. Set BOOTSTRAP_CONFIRM="CREATE_INITIAL_SUPER_ADMIN".',
    };
  }

  const mode = params.authMode?.trim().toLowerCase() === "google" ? "google" : "password";

  const name = params.name?.trim() ?? "";
  if (name.length < 2 || name.length > 120) {
    return {
      ok: false,
      message: "Administrator name must be between 2 and 120 characters.",
    };
  }

  const email = params.email?.trim().toLowerCase() ?? "";
  if (!email || email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      message: "A valid administrator email address is required.",
    };
  }

  const normalizedAllowed = params.allowedEmail?.trim().toLowerCase() ?? "";
  if (normalizedAllowed && email !== normalizedAllowed) {
    return {
      ok: false,
      message: `Bootstrap email must exactly match ADMIN_ALLOWED_EMAIL (${normalizedAllowed}).`,
    };
  }

  if (mode === "google") {
    return {
      ok: true,
      authMode: "google",
      normalizedEmail: email,
      name,
    };
  }

  const password = params.password ?? "";
  if (password.length < 12 || password.length > 128) {
    return {
      ok: false,
      message: "Password must be between 12 and 128 characters.",
    };
  }

  const emailPrefix = email.split("@")[0] ?? "";
  if (
    COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) ||
    (emailPrefix.length >= 4 && password.toLowerCase().includes(emailPrefix))
  ) {
    return {
      ok: false,
      message: "Password is too weak or contains the account email identifier.",
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  if (!hasLower || !hasUpper || !hasDigitOrSymbol) {
    return {
      ok: false,
      message:
        "Password must include uppercase, lowercase, and at least one digit or symbol.",
    };
  }

  return {
    ok: true,
    authMode: "password",
    normalizedEmail: email,
    name,
  };
}
