/**
 * Login em duas etapas: e-mail + senha → código OTP de 6 dígitos enviado por e-mail.
 * POST /api/auth/user/login             → devolve o desafio (challengeToken)
 * POST /api/auth/user/login/verify-otp  → { challengeToken, code } → sessão
 * POST /api/auth/user/login/resend-otp  → { challengeToken } → novo código
 */

export interface LoginOtpChallenge {
  challengeToken: string;
  /** E-mail mascarado para exibição (ex.: "ma***@empresa.com"). */
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export type LoginResult =
  | { status: "error"; message: string }
  | { status: "otp"; challenge: LoginOtpChallenge }
  | { status: "success" };

export type VerifyLoginOtpResult =
  | { status: "success" }
  /** `restart`: a tentativa de login acabou (expirou/bloqueou) e é preciso informar a senha de novo. */
  | { status: "error"; message: string; restart: boolean };

export function parseLoginOtpChallenge(data: unknown): LoginOtpChallenge | null {
  if (!data || typeof data !== "object") return null;
  const value = data as Record<string, unknown>;

  if (value.otpRequired !== true || typeof value.challengeToken !== "string") {
    return null;
  }

  return {
    challengeToken: value.challengeToken,
    email: typeof value.email === "string" ? value.email : "",
    expiresInSeconds: typeof value.expiresInSeconds === "number" ? value.expiresInSeconds : 300,
    resendCooldownSeconds:
      typeof value.resendCooldownSeconds === "number" ? value.resendCooldownSeconds : 30,
  };
}
