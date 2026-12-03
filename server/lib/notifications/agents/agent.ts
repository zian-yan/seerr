import type { IssueStatus, IssueType } from '@server/constants/issue';
import type Media from '@server/entity/Media';
import type { MediaRequest } from '@server/entity/MediaRequest';
import type { User } from '@server/entity/User';
import type { NotificationAgentConfig } from '@server/lib/settings';
import type { Notification } from '..';

/**
 * The Issues module was removed from this deployment. These structural types
 * only keep the shared notification agents compiling for third-party payload
 * templates - nothing emits ISSUE_* notifications anymore.
 */
export interface NotificationIssueRef {
  id: number;
  issueType: IssueType;
  status: IssueStatus;
  createdBy: {
    id?: number;
    displayName: string;
    email?: string;
    avatar?: string;
    settings?: Record<string, unknown>;
  };
  modifiedBy?: { id?: number; displayName: string } | null;
}

export interface NotificationIssueCommentRef {
  message: string;
  user: { id?: number; displayName: string };
}

export interface NotificationPayload {
  event?: string;
  subject: string;
  notifySystem: boolean;
  notifyAdmin: boolean;
  notifyUser?: User;
  media?: Media;
  image?: string;
  message?: string;
  extra?: { name: string; value: string }[];
  request?: MediaRequest;
  issue?: NotificationIssueRef;
  comment?: NotificationIssueCommentRef;
  pendingRequestsCount?: number;
}

export abstract class BaseAgent<T extends NotificationAgentConfig> {
  protected settings?: T;
  public constructor(settings?: T) {
    this.settings = settings;
  }

  protected abstract getSettings(): T;
}

export interface NotificationAgent {
  shouldSend(): boolean;
  send(type: Notification, payload: NotificationPayload): Promise<boolean>;
}
