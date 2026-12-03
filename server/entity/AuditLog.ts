import { MediaType } from '@server/constants/media';
import { DbAwareColumn } from '@server/utils/DbColumnHelper';
import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum AuditAction {
  REQUEST_CREATED = 'request.created',
  REQUEST_APPROVED = 'request.approved',
  REQUEST_DECLINED = 'request.declined',
  REQUEST_COMPLETED = 'request.completed',
  REQUEST_REMOVED = 'request.removed',
}

/**
 * Flat operation log. It intentionally stores denormalised labels (title,
 * mediaType) so entries stay readable even after the media row is deleted.
 */
@Entity()
@Index(['createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn()
  public id: number;

  @Column({ type: 'varchar' })
  @Index()
  public action: AuditAction;

  @Column({ nullable: true, type: 'int' })
  @Index()
  public requestId?: number | null;

  @Column({ nullable: true, type: 'int' })
  @Index()
  public userId?: number | null;

  @Column({ nullable: true, type: 'varchar' })
  public mediaType?: MediaType | null;

  @Column({ nullable: true, type: 'int' })
  public tmdbId?: number | null;

  @Column({ nullable: true, type: 'varchar' })
  public title?: string | null;

  @Column({ nullable: true, type: 'text' })
  public detail?: string | null;

  @DbAwareColumn({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  public createdAt: Date;

  constructor(init?: Partial<AuditLog>) {
    Object.assign(this, init);
  }
}

export default AuditLog;
