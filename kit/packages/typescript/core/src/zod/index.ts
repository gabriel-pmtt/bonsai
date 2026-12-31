import { z } from "zod";

/** Input schema for procedures that act on a single row identified by its external `publicId`. */
export const PublicIdSchema = z.object({ publicId: z.string().min(1) });
