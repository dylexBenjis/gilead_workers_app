import z from "zod";


export const userSchema = z.object({
    uid: z.string().trim().max(120, "UID is too long").optional(),
    firstName: z
      .string()
      .trim()
      .min(2, "First name is too short")
      .max(120, "First name is too long").optional(),
    lastName: z
      .string()
      .trim()
      .min(2, "Last name is too short")
      .max(120, "Last name is too long").optional(),
    phoneNumber: z
      .string()
      .trim()
      .max(30, "Phone number is too long")
      .nullable()
      .optional(),
    photoURL: z.string().trim().nullable().optional(),
    role: z.string().default("employee"),
    email: z.string().trim().email("Invalid email address"),
    address: z.string().trim().max(120, "Address is too long").optional(),
    postCode: z.string().trim().max(20, "Post code is too long").optional(),
    nextShifts: z.array(z.string().trim().max(120, "Next shift is too long")).optional(),
    // shift ids the worker has worked (clocked out of); written by the server only
    pastShifts: z.array(z.string()).optional(),
});

export type UserSchema = z.infer<typeof userSchema>;