import { z } from 'zod';
import { User } from '../models/User';

// ---- Request ----
export const loginRequestSchema = z.object({
  personalNumber: z.string().trim().min(1).max(32),
  password: z.string().min(1).max(256),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const otpRequestSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().regex(/^\d{6}$/, 'OTP harus 6 digit'),
});
export type OtpRequest = z.infer<typeof otpRequestSchema>;

// ---- Response (bentuk JSON untuk React Native) ----
export interface UserDto {
  id: string;
  personalNumber: string;
  displayName: string | null;
}

export interface LoginResponseDto {
  challengeId: string;
  next: 'otp';
}

export interface OtpResponseDto {
  accessToken: string;
  expiresIn: number;
  user: UserDto;
}

export const toUserDto = (u: User): UserDto => ({
  id: u.id,
  personalNumber: u.personalNumber,
  displayName: u.displayName,
});
