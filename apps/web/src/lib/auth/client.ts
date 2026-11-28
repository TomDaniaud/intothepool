"use client";

import { createAuthClient } from "@neon/auth/next";

/** Client d'authentification du navigateur (parle à /api/auth) */
export const authClient = createAuthClient();
