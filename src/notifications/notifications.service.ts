import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginatedResult, paginate } from '../common/types';
import { FilterNotificationsDto } from './dto/notifications.dto';
import { Notification, NotificationType } from './entities/notification.entity';

export const MAX_NOTIFICATIONS = 500;

export type NewNotification = Pick<Notification, 'type' | 'message' | 'invoiceId' | 'listingId'>;

@Injectable()
export class NotificationsService {
  // In-memory store (wallet → notifications, newest first) — replace with DB in production
  private readonly inboxes = new Map<string, Notification[]>();
  private readonly mutedTypes = new Map<string, Set<NotificationType>>();

  notify(wallet: string, notification: NewNotification): void {
    if (this.mutedTypes.get(wallet)?.has(notification.type)) return;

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

  markRead(wallet: string, id: string): Notification {
    const notification = this.findOne(wallet, id);
    notification.readAt ??= new Date();
    return notification;
  }

  markAllRead(wallet: string): { updated: number } {
    const unread = this.getInbox(wallet).filter((n) => n.readAt === null);
    const now = new Date();
    unread.forEach((n) => (n.readAt = now));
    return { updated: unread.length };
  }

  remove(wallet: string, id: string): void {
    const notification = this.findOne(wallet, id);
    this.inboxes.set(wallet, this.getInbox(wallet).filter((n) => n !== notification));
  }

  getPreferences(wallet: string): { mutedTypes: NotificationType[] } {
    return { mutedTypes: [...(this.mutedTypes.get(wallet) ?? [])] };
  }

  setPreferences(wallet: string, mutedTypes: NotificationType[]): { mutedTypes: NotificationType[] } {
    this.mutedTypes.set(wallet, new Set(mutedTypes));
    return this.getPreferences(wallet);
  }

  private findOne(wallet: string, id: string): Notification {
    const notification = this.getInbox(wallet).find((n) => n.id === id);
    if (!notification) throw new NotFoundException(`Notification with id "${id}" was not found`);
    return notification;
  }

  private getInbox(wallet: string): Notification[] {
    return this.inboxes.get(wallet) ?? [];
  }
}
