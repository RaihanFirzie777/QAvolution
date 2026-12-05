import { DataSource, Repository } from 'typeorm';
import { Session } from '../models/Session';
import { User } from '../models/User';

export class SessionRepository {
  private readonly repo: Repository<Session>;

  constructor(ds: DataSource) {
    this.repo = ds.getRepository(Session);
  }

  create(user: User, briamToken: string, expiresAt: Date): Promise<Session> {
    return this.repo.save(this.repo.create({ user, briamToken, expiresAt, revokedAt: null }));
  }

  findByIdWithUser(id: string): Promise<Session | null> {
    return this.repo.findOne({ where: { id }, relations: { user: true } });
  }

  async revoke(id: string, at: Date): Promise<void> {
    await this.repo.update({ id }, { revokedAt: at });
  }
}
