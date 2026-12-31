import { Injectable } from '@nestjs/common';
import { PaginatedResult, paginate } from '../common/types';
import { FilterNotificationsDto } from './dto/notifications.dto';
import { Notification } from './entities/notification.entity';

export const MAX_NOTIFICATIONS = 500;

export type NewNotification = Pick<Notification, 'type' | 'message' | 'invoiceId' | 'listingId'>;

@Injectable()
export class NotificationsService {
  // In-memory store (wallet → notifications, newest first) — replace with DB in production
  private readonly inboxes = new Map<string, Notification[]>();

  notify(wallet: string, notification: NewNotification): void {
    const inbox = this.getInbox(wallet);
    inbox.unshift({
      ...notification,
      id: crypto.randomUUID(),
      readAt: null,
      createdAt: new Date(),
    });
    // Drop the oldest so an inbox cannot grow without limit
    this.inboxes.set(wallet, inbox.slice(0, MAX_NOTIFICATIONS));
  }

  list(wallet: string, filters: FilterNotificationsDto = {}): PaginatedResult<Notification> {
    const results = this.getInbox(wallet)
      .filter((n) => !filters.type || n.type === filters.type)
      .filter((n) => filters.unread !== 'true' || n.readAt === null);
    return paginate(results, filters.page ?? 1, filters.limit ?? 20);
  }

  countUnread(wallet: string): { unread: number } {
    return { unread: this.getInbox(wallet).filter((n) => n.readAt === null).length };
  }

  private getInbox(wallet: string): Notification[] {
    return this.inboxes.get(wallet) ?? [];
  }
}
