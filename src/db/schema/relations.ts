import { relations } from "drizzle-orm";
import {
  activityLogs,
  advertisementSlots,
  advertisements,
  siteSettings,
} from "./admin";
import { breakingNews, breakingNewsSchedule } from "./breaking";
import { epaperEditions, epaperPages, epaperPublicationHistory } from "./epaper";
import { mediaAssets, mediaFolders, mediaMetadata } from "./media";
import {
  articleAuthors,
  articleCategories,
  articleImages,
  articleRevisions,
  articles,
  articleSources,
  articleTags,
  categories,
  subcategories,
  tags,
} from "./news";
import {
  passwordResetTokens,
  permissions,
  rolePermissions,
  roles,
  sessions,
  userRoles,
  users,
} from "./security";
import {
  articleStatusHistory,
  editorialComments,
  editorialReviews,
  scheduledPublications,
} from "./workflow";

export const rolesRelations = relations(roles, ({ many }) => ({
  usersWithPrimaryRole: many(users),
  userRoles: many(userRoles),
  rolePermissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleId], references: [roles.id] }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  primaryRole: one(roles, {
    fields: [users.primaryRoleId],
    references: [roles.id],
  }),
  avatarMedia: one(mediaAssets, {
    fields: [users.avatarMediaId],
    references: [mediaAssets.id],
  }),
  userRoles: many(userRoles, { relationName: "userRoleUser" }),
  sessions: many(sessions),
  passwordResetTokens: many(passwordResetTokens),
  authoredArticles: many(articles, { relationName: "articleCreator" }),
  uploadedMedia: many(mediaAssets),
  epaperEditions: many(epaperEditions, { relationName: "epaperCreator" }),
  activityLogs: many(activityLogs),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
    relationName: "userRoleUser",
  }),
  role: one(roles, { fields: [userRoles.roleId], references: [roles.id] }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, { fields: [passwordResetTokens.userId], references: [users.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  subcategories: many(subcategories),
  primaryArticles: many(articles),
  articleCategories: many(articleCategories),
}));

export const subcategoriesRelations = relations(subcategories, ({ one, many }) => ({
  category: one(categories, {
    fields: [subcategories.categoryId],
    references: [categories.id],
  }),
  primaryArticles: many(articles),
}));

export const articlesRelations = relations(articles, ({ one, many }) => ({
  primaryCategory: one(categories, {
    fields: [articles.primaryCategoryId],
    references: [categories.id],
  }),
  primarySubcategory: one(subcategories, {
    fields: [articles.primarySubcategoryId],
    references: [subcategories.id],
  }),
  featuredMedia: one(mediaAssets, {
    fields: [articles.featuredMediaId],
    references: [mediaAssets.id],
  }),
  creator: one(users, {
    fields: [articles.createdBy],
    references: [users.id],
    relationName: "articleCreator",
  }),
  revisions: many(articleRevisions),
  authors: many(articleAuthors),
  categories: many(articleCategories),
  tags: many(articleTags),
  sources: many(articleSources),
  images: many(articleImages),
  reviews: many(editorialReviews),
  comments: many(editorialComments),
  statusHistory: many(articleStatusHistory),
  scheduledPublication: one(scheduledPublications, {
    fields: [articles.id],
    references: [scheduledPublications.articleId],
  }),
  breakingNewsItems: many(breakingNews),
}));

export const articleRevisionsRelations = relations(articleRevisions, ({ one }) => ({
  article: one(articles, { fields: [articleRevisions.articleId], references: [articles.id] }),
  editor: one(users, { fields: [articleRevisions.editedBy], references: [users.id] }),
}));

export const articleAuthorsRelations = relations(articleAuthors, ({ one }) => ({
  article: one(articles, { fields: [articleAuthors.articleId], references: [articles.id] }),
  user: one(users, { fields: [articleAuthors.userId], references: [users.id] }),
}));

export const articleCategoriesRelations = relations(articleCategories, ({ one }) => ({
  article: one(articles, { fields: [articleCategories.articleId], references: [articles.id] }),
  category: one(categories, {
    fields: [articleCategories.categoryId],
    references: [categories.id],
  }),
  subcategory: one(subcategories, {
    fields: [articleCategories.subcategoryId],
    references: [subcategories.id],
  }),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  articleTags: many(articleTags),
}));

export const articleTagsRelations = relations(articleTags, ({ one }) => ({
  article: one(articles, { fields: [articleTags.articleId], references: [articles.id] }),
  tag: one(tags, { fields: [articleTags.tagId], references: [tags.id] }),
}));

export const articleSourcesRelations = relations(articleSources, ({ one }) => ({
  article: one(articles, { fields: [articleSources.articleId], references: [articles.id] }),
}));

export const articleImagesRelations = relations(articleImages, ({ one }) => ({
  article: one(articles, { fields: [articleImages.articleId], references: [articles.id] }),
  media: one(mediaAssets, { fields: [articleImages.mediaId], references: [mediaAssets.id] }),
}));

export const editorialReviewsRelations = relations(editorialReviews, ({ one }) => ({
  article: one(articles, { fields: [editorialReviews.articleId], references: [articles.id] }),
  reviewer: one(users, { fields: [editorialReviews.reviewerId], references: [users.id] }),
}));

export const editorialCommentsRelations = relations(editorialComments, ({ one }) => ({
  article: one(articles, { fields: [editorialComments.articleId], references: [articles.id] }),
  author: one(users, { fields: [editorialComments.authorId], references: [users.id] }),
  parentComment: one(editorialComments, {
    fields: [editorialComments.parentCommentId],
    references: [editorialComments.id],
  }),
}));

export const articleStatusHistoryRelations = relations(articleStatusHistory, ({ one }) => ({
  article: one(articles, {
    fields: [articleStatusHistory.articleId],
    references: [articles.id],
  }),
  changedByUser: one(users, {
    fields: [articleStatusHistory.changedBy],
    references: [users.id],
  }),
}));

export const scheduledPublicationsRelations = relations(scheduledPublications, ({ one }) => ({
  article: one(articles, {
    fields: [scheduledPublications.articleId],
    references: [articles.id],
  }),
  scheduledByUser: one(users, {
    fields: [scheduledPublications.scheduledBy],
    references: [users.id],
  }),
}));

export const mediaFoldersRelations = relations(mediaFolders, ({ one, many }) => ({
  parent: one(mediaFolders, {
    fields: [mediaFolders.parentId],
    references: [mediaFolders.id],
  }),
  assets: many(mediaAssets),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one, many }) => ({
  folder: one(mediaFolders, {
    fields: [mediaAssets.folderId],
    references: [mediaFolders.id],
  }),
  uploader: one(users, { fields: [mediaAssets.uploadedBy], references: [users.id] }),
  metadata: one(mediaMetadata, {
    fields: [mediaAssets.id],
    references: [mediaMetadata.mediaId],
  }),
  articleImages: many(articleImages),
}));

export const mediaMetadataRelations = relations(mediaMetadata, ({ one }) => ({
  media: one(mediaAssets, { fields: [mediaMetadata.mediaId], references: [mediaAssets.id] }),
}));

export const epaperEditionsRelations = relations(epaperEditions, ({ one, many }) => ({
  coverMedia: one(mediaAssets, {
    fields: [epaperEditions.coverMediaId],
    references: [mediaAssets.id],
  }),
  pdfMedia: one(mediaAssets, {
    fields: [epaperEditions.pdfMediaId],
    references: [mediaAssets.id],
  }),
  creator: one(users, {
    fields: [epaperEditions.createdBy],
    references: [users.id],
    relationName: "epaperCreator",
  }),
  pages: many(epaperPages),
  publicationHistory: many(epaperPublicationHistory),
}));

export const epaperPagesRelations = relations(epaperPages, ({ one }) => ({
  edition: one(epaperEditions, {
    fields: [epaperPages.editionId],
    references: [epaperEditions.id],
  }),
  imageMedia: one(mediaAssets, {
    fields: [epaperPages.imageMediaId],
    references: [mediaAssets.id],
  }),
  thumbnailMedia: one(mediaAssets, {
    fields: [epaperPages.thumbnailMediaId],
    references: [mediaAssets.id],
  }),
}));

export const epaperPublicationHistoryRelations = relations(
  epaperPublicationHistory,
  ({ one }) => ({
    edition: one(epaperEditions, {
      fields: [epaperPublicationHistory.editionId],
      references: [epaperEditions.id],
    }),
    actor: one(users, {
      fields: [epaperPublicationHistory.actorId],
      references: [users.id],
    }),
  }),
);

export const breakingNewsRelations = relations(breakingNews, ({ one, many }) => ({
  linkedArticle: one(articles, {
    fields: [breakingNews.linkedArticleId],
    references: [articles.id],
  }),
  schedules: many(breakingNewsSchedule),
}));

export const breakingNewsScheduleRelations = relations(breakingNewsSchedule, ({ one }) => ({
  item: one(breakingNews, {
    fields: [breakingNewsSchedule.breakingNewsId],
    references: [breakingNews.id],
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  actor: one(users, { fields: [activityLogs.actorUserId], references: [users.id] }),
}));

export const siteSettingsRelations = relations(siteSettings, ({ one }) => ({
  updater: one(users, { fields: [siteSettings.updatedBy], references: [users.id] }),
}));

export const advertisementSlotsRelations = relations(advertisementSlots, ({ many }) => ({
  advertisements: many(advertisements),
}));

export const advertisementsRelations = relations(advertisements, ({ one }) => ({
  slot: one(advertisementSlots, {
    fields: [advertisements.slotId],
    references: [advertisementSlots.id],
  }),
  creativeMedia: one(mediaAssets, {
    fields: [advertisements.creativeMediaId],
    references: [mediaAssets.id],
  }),
}));
