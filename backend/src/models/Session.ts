import { Column, CreateDateColumn, Entity, ManyToOne, PrimaryGeneratedColumn, Relation } from 'typeorm';
import { dateColumnType } from './columnTypes';
import { User } from './User';

@Entity('sessions')
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: Relation<User>;

  /** Token SSO BRIAM. Hanya di server; jangan pernah dikirim ke klien atau dicatat di log. */
  @Column({ type: 'text' })
  briamToken!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: dateColumnType })
  expiresAt!: Date;

  @Column({ type: dateColumnType, nullable: true })
  revokedAt!: Date | null;
}
