import { RequestHandler } from 'express';
import { ProfileService } from '../services/profileService';

export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  get: RequestHandler = async (req, res, next) => {
    try {
      res.json(await this.profile.getProfile(req.auth!.userId));
    } catch (e) {
      next(e);
    }
  };
}
