import { z } from "zod";

export const loginRequest = z.object({ password: z.string().max(1000) });
