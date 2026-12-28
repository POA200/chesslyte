import { z } from "zod";
import { BoardTheme, PieceSet } from "@/generated/prisma/enums";
import { passwordSchema } from "./auth";

const checkboxSchema = z.preprocess(
  (value) =>
    value === true || value === "on" || value === "true" || value === "1",
  z.boolean(),
);

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(50, "Display name must be at most 50 characters."),
  bio: z
    .string()
    .trim()
    .max(280, "Bio must be at most 280 characters.")
    .transform((value) => (value.length > 0 ? value : null)),
});

export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Choose a password different from your current one.",
    path: ["newPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const preferencesSchema = z.object({
  boardTheme: z.enum(BoardTheme),
  pieceSet: z.enum(PieceSet),
  soundEnabled: checkboxSchema,
  showCoordinates: checkboxSchema,
  animationsEnabled: checkboxSchema,
  dailyGoalMinutes: z.coerce
    .number()
    .int("Enter a whole number of minutes.")
    .min(5, "Choose at least 5 minutes.")
    .max(180, "Choose at most 180 minutes."),
});

export type PreferencesInput = z.infer<typeof preferencesSchema>;
