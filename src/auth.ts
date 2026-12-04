import NextAuth, { AuthError } from "next-auth";
import Google from "next-auth/providers/google";

import { isAdminEmail } from "@/lib/admin-emails";

const VISITOR_AUTH_ERRORS = new Set<string>([
  "UnknownAction",
  "AccessDenied",
  "MissingCSRF",
  "InvalidCheck",
  "InvalidCallbackUrl",
  "JWTSessionError",
  "OAuthCallbackError",
  "SignOutError",
]);

function causedByVisitor(error: Error) {
  if (error instanceof AuthError) return VISITOR_AUTH_ERRORS.has(error.type);
  return /^Provider with id ".*" not found/.test(error.message);
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  logger: {
    error(error) {
      if (causedByVisitor(error)) return;
      console.error(error);
    },
  },
  providers: [
    Google({ authorization: { params: { prompt: "select_account" } } }),
  ],
  callbacks: {
    signIn({ profile }) {
      return profile?.email_verified === true && isAdminEmail(profile.email);
    },
  },
  session: { maxAge: 12 * 60 * 60 },
  pages: {
    signIn: "/admin/login",
    error: "/admin/login",
  },
});
