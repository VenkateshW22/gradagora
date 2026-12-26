import { Module } from '@nestjs/common';

/**
 * NotificationModule (HLD Section 2)
 * Owned tables: notifications (per LLD Section 1.6)
 * Boundary rule: Leaf consumer — never query or mutate another module's tables directly.
 */
@Module({})
export class NotificationModule {}
