import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";

import { presentationEnabled } from "@/lib/presentation";
import { prisma } from "@/lib/prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
  },
  advanced: {
    ...(presentationEnabled() ? { cookiePrefix: "hesaba-demo" } : {}),
    database: {
      generateId: false,
      joins: true,
    },
  },
});
