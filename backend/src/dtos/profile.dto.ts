import { User } from '../models/User';

export interface ProfileDto {
  id: string;
  personalNumber: string;
  displayName: string | null;
  lastLoginAt: string | null;
}

export const toProfileDto = (u: User): ProfileDto => ({
  id: u.id,
  personalNumber: u.personalNumber,
  displayName: u.displayName,
  lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null,
});
