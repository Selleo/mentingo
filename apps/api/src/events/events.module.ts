import { Global, Module } from "@nestjs/common";

import { AnnouncementsModule } from "src/announcements/announcements.module";
import { AnnouncementEmailHandler } from "src/announcements/handlers/announcement-email.handler";
import { AuthModule } from "src/auth/auth.module";
import { BunnyStreamModule } from "src/bunny/bunnyStream.module";
import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { EmailModule } from "src/common/emails/emails.module";
import { CourseChatModule } from "src/course-chat/course-chat.module";
import { CourseChatMentionEmailHandler } from "src/course-chat/handlers/course-chat-mention-email.handler";
import { CourseModule } from "src/courses/course.module";
import { FileModule } from "src/file/files.module";
import { GroupModule } from "src/group/group.module";
import { S3Module } from "src/s3/s3.module";
import { S3Service } from "src/s3/s3.service";
import { SettingsModule } from "src/settings/settings.module";
import { StatisticsModule } from "src/statistics/statistics.module";
import { StatisticsService } from "src/statistics/statistics.service";
import { NotifyAdminsHandler } from "src/user/handlers/notify-admins.handler";
import { NotifyUsersHandler } from "src/user/handlers/notify-users.handler";
import { TenantUserCapacityAlertHandler } from "src/user/handlers/tenant-user-capacity-alert.handler";
import { CapacityChangedHandler, VoiceThresholdHandler } from "src/user/handlers/voice.handler";
import { UserModule } from "src/user/user.module";

@Global()
@Module({
  imports: [
    AnnouncementsModule,
    UserModule,
    EmailModule,
    FileModule,
    S3Module,
    BunnyStreamModule,
    StatisticsModule,
    AuthModule,
    SettingsModule,
    CourseModule,
    CourseChatModule,
    GroupModule,
  ],
  exports: [],
  providers: [
    NotifyAdminsHandler,
    NotifyUsersHandler,
    CapacityChangedHandler,
    VoiceThresholdHandler,
    TenantUserCapacityAlertHandler,
    AnnouncementEmailHandler,
    CourseChatMentionEmailHandler,
    S3Service,
    BunnyStreamService,
    StatisticsService,
  ],
})
export class EventsModule {}
