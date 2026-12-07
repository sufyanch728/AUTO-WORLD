import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { ADMIN_LOGIN, sessionMaxAgeSeconds } from "@/lib/session-config";
import { verifyAdminCredentials } from "@/services/admin-auth";

/**
 * Auth.js (FR-AUTH-002, 006): email and password, JWT sessions in an HttpOnly,
 * SameSite=Lax cookie (Secure on https). There is no sign-up route (FR-AUTH-008).
 * Every admin page, Route Handler and server action re-checks the account through
 * lib/admin-session.ts; this config only issues and reads the session.
 */

declare module "next-auth" {
  interface User {
    passwordVersion?: number;
  }
  interface Session {
    /** Sign-in time (ms): sessions end maxAge after it, however active (FR-AUTH-006). */
    authTime?: number;
    /** Password version at sign-in; a later password change ends the session. */
    passwordVersion?: number;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    authTime?: number;
    passwordVersion?: number;
  }
}

class RateLimitedSignIn extends CredentialsSignin {
  code = "rate_limited";
}

const maxAge = sessionMaxAgeSeconds();

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge },
  jwt: { maxAge },
  pages: { signIn: ADMIN_LOGIN, error: ADMIN_LOGIN },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const h = await headers();
        const ip =
          h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
        const result = await verifyAdminCredentials(credentials, ip);
        if (result.kind === "rate_limited") throw new RateLimitedSignIn();
        if (result.kind === "invalid") return null;
        const { id, name, email, passwordVersion } = result.admin;
        return { id, name, email, passwordVersion };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.authTime = Date.now();
        token.passwordVersion = user.passwordVersion ?? 0;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.authTime = token.authTime;
      session.passwordVersion = token.passwordVersion;
      return session;
    },
  },
});
