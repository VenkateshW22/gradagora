import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CreateCommentDtoSchema,
  CreatePostDtoSchema,
  PostQueryFilterDtoSchema,
  UpdatePostDtoSchema,
  type BookmarkToggleResponseDto,
  type CommentDto,
  type CompanyDto,
  type CreateCommentDto,
  type CreatePostDto,
  type PaginatedResponse,
  type PostQueryFilterDto,
  type PostResponseDto,
  type TagDto,
  type UpdatePostDto,
  type VoteToggleResponseDto,
} from '@gradagora/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit, RedisRateLimitGuard } from '../../common/guards/redis-rate-limit.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DiscussionService } from './discussion.service';

@ApiTags('discussion')
@ApiBearerAuth()
@Controller()
export class DiscussionController {
  constructor(private readonly discussionService: DiscussionService) {}

  @Get('companies')
  @ApiOperation({ summary: 'List companies with published post counts' })
  async listCompanies(): Promise<{ data: CompanyDto[] }> {
    const data = await this.discussionService.listCompanies();
    return { data };
  }

  @Get('tags')
  @ApiOperation({ summary: 'List available interview topic tags' })
  async listTags(): Promise<{ data: TagDto[] }> {
    const data = await this.discussionService.listTags();
    return { data };
  }

  @Get('posts')
  @ApiOperation({ summary: 'Faceted & full-text search across interview posts' })
  async searchPosts(
    @Query(new ZodValidationPipe(PostQueryFilterDtoSchema)) query: PostQueryFilterDto,
    @CurrentUser() viewer: AuthenticatedUser,
  ): Promise<PaginatedResponse<PostResponseDto>> {
    return this.discussionService.searchPosts(query, viewer);
  }

  @Post('posts')
  @Roles('STUDENT', 'ALUMNI', 'FACULTY')
  @UseGuards(RedisRateLimitGuard)
  @RateLimit(10, 60)
  @ApiOperation({ summary: 'Create a structured interview experience post (FR-2.1)' })
  @ApiResponse({ status: 201, description: 'Post created' })
  async createPost(
    @Body(new ZodValidationPipe(CreatePostDtoSchema)) body: CreatePostDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ data: PostResponseDto }> {
    const data = await this.discussionService.createPost(body, actor);
    return { data };
  }

  @Get('posts/:id')
  @ApiOperation({ summary: 'Get interview post details with accountable anonymity & media URLs' })
  async getPostById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() viewer: AuthenticatedUser,
  ): Promise<{ data: PostResponseDto }> {
    const data = await this.discussionService.getPostById(id, viewer);
    return { data };
  }

  @Patch('posts/:id')
  @ApiOperation({ summary: 'Update a post and enforce post_status state machine transitions' })
  @ApiResponse({ status: 409, description: 'Invalid post_status transition' })
  async updatePost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdatePostDtoSchema)) body: UpdatePostDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ data: PostResponseDto }> {
    const data = await this.discussionService.updatePost(id, body, actor, req.ip ?? null);
    return { data };
  }

  @Post('posts/:id/vote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atomically toggle upvote on a post' })
  async toggleVote(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ data: VoteToggleResponseDto }> {
    const data = await this.discussionService.toggleVote(id, actor);
    return { data };
  }

  @Post('posts/:id/bookmark')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Toggle bookmark on a post' })
  async toggleBookmark(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ data: BookmarkToggleResponseDto }> {
    const data = await this.discussionService.toggleBookmark(id, actor);
    return { data };
  }

  @Get('posts/:id/comments')
  @ApiOperation({ summary: 'List nested comments for a post with accountable anonymity' })
  async listComments(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() viewer: AuthenticatedUser,
  ): Promise<{ data: CommentDto[] }> {
    const data = await this.discussionService.listComments(id, viewer);
    return { data };
  }

  @Post('posts/:id/comments')
  @UseGuards(RedisRateLimitGuard)
  @RateLimit(10, 60)
  @ApiOperation({ summary: 'Create a top-level or nested comment' })
  async createComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CreateCommentDtoSchema)) body: CreateCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ data: CommentDto }> {
    const data = await this.discussionService.createComment(id, body, actor);
    return { data };
  }

  @Post('posts/:id/verify')
  @Roles('FACULTY', 'SUPER_ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark post as Faculty Verified and write audit log (FR-2.5, FR-4.2)' })
  async verifyPost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ data: PostResponseDto }> {
    const data = await this.discussionService.verifyPost(id, actor, req.ip ?? null);
    return { data };
  }
}
