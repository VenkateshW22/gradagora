import { Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { NotificationDto, NotificationListResponseDto } from '@gradagora/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { NotificationService } from './notification.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @ApiOperation({ summary: 'List authenticated user notifications and unread count' })
  async listNotifications(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<NotificationListResponseDto> {
    return this.notificationService.listForUser(user.userId);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  async markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: NotificationDto }> {
    const data = await this.notificationService.markAsRead(id, user.userId);
    return { data };
  }
}
