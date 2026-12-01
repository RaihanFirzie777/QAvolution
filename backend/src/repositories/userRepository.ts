import { DataSource, Repository } from 'typeorm';
import { User } from '../models/User';

export class UserRepository {
  private readonly repo: Repository<User>;

  constructor(ds: DataSource) {
    this.repo = ds.getRepository(User);
  }

  findById(id: string): Promise<User | null> {
    return this.repo.findOne({ where: { id } });
  }

  findByPersonalNumber(personalNumber: string): Promise<User | null> {
    return this.repo.findOne({ where: { personalNumber } });
  }

  create(data: Pick<User, 'personalNumber'> & Partial<User>): User {
    return this.repo.create(data);
  }

  save(user: User): Promise<User> {
    return this.repo.save(user);
  }
}
