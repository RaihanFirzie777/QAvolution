import { Errors } from '../config/errors';
import { ProfileDto, toProfileDto } from '../dtos/profile.dto';
import { UserRepository } from '../repositories/userRepository';

export class ProfileService {
  constructor(private readonly users: UserRepository) {}

  async getProfile(userId: string): Promise<ProfileDto> {
    const user = await this.users.findById(userId);
    if (!user) throw Errors.sessionInvalid();
    return toProfileDto(user);
  }
}
