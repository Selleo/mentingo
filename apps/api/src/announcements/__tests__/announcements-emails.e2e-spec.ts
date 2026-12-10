import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";

import { AnnouncementsSchedulerService } from "src/announcements/announcements-scheduler.service";
import { EmailAdapter } from "src/common/emails/adapters/email.adapter";

import {
  announcementTranslation,
  arrangeGroupWithMembers,
  arrangeSignedInAnnouncementUser,
  asDefaultAnnouncementsTenant,
  buildAnnouncementBody,
  createAnnouncementAs,
  findAnnouncementRecipientIds,
  makeScheduledAnnouncementDue,
} from "../../../test/helpers/announcements";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import { getFutureScheduleStep } from "../../../test/helpers/live-training";
import { DEFAULT_TEST_TENANT_HOST } from "../../../test/helpers/tenant-helpers";
import {
  arrangeUserWithRole,
  createUserManagementTestContext,
  resetUserManagementTenant,
  updateUserSetting,
} from "../../../test/helpers/user-management";

import type { AnnouncementsTenant } from "../../../test/helpers/announcements";
import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import type { UserManagementTestContext } from "../../../test/helpers/user-management";

describe("Announcement emails (e2e)", () => {
  let context: UserManagementTestContext;
  let tenant: AnnouncementsTenant;
  let emailAdapter: EmailTestingAdapter;

  beforeAll(async () => {
    context = await createUserManagementTestContext({ manualAutomationEmails: true });
    tenant = asDefaultAnnouncementsTenant(context);
    emailAdapter = context.app.get<EmailAdapter, EmailTestingAdapter>(EmailAdapter);
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
    emailAdapter.clearEmails();
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  const deliverEmails = () => deliverPendingAutomationEmails(context.app, context.tenantId);

  const sentEmailsByRecipient = () =>
    emailAdapter
      .getAllEmails()
      .map(({ to, subject, text }) => ({
        to,
        subject,
        text: text?.replace(/\s+/g, " ").trim() ?? "",
      }))
      .sort((first, second) => String(first.to).localeCompare(String(second.to)));

  it("emails each recipient in their own language with the content as plain text", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const englishReader = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const polishReader = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    await updateUserSetting(context, polishReader.id, "language", SUPPORTED_LANGUAGES.PL);

    await createAnnouncementAs(
      tenant,
      author,
      buildAnnouncementBody({
        sendEmail: true,
        translations: [
          announcementTranslation(
            SUPPORTED_LANGUAGES.EN,
            "Office closure",
            "<p>Closed on <strong>Friday</strong> &amp; Monday</p>",
          ),
          announcementTranslation(
            SUPPORTED_LANGUAGES.PL,
            "Zamkniecie biura",
            "<p>Zamkniete w <em>piatek</em></p>",
          ),
        ],
      }),
    );
    await deliverEmails();

    const notificationsLink = `${DEFAULT_TEST_TENANT_HOST}/notifications`;
    expect(sentEmailsByRecipient()).toEqual(
      [
        {
          to: englishReader.email,
          subject: "Office closure",
          text: expect.stringContaining(
            `Office closure Closed on Friday & Monday Open notifications ${notificationsLink}`,
          ),
        },
        {
          to: polishReader.email,
          subject: "Zamkniecie biura",
          text: expect.stringContaining(
            `Zamkniecie biura Zamkniete w piatek Otwórz powiadomienia ${notificationsLink}`,
          ),
        },
      ].sort((first, second) => first.to.localeCompare(second.to)),
    );
  });

  it("emails the base language translation to a recipient whose language was not written", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const polishReader = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    await updateUserSetting(context, polishReader.id, "language", SUPPORTED_LANGUAGES.PL);

    await createAnnouncementAs(
      tenant,
      author,
      buildAnnouncementBody({
        sendEmail: true,
        translations: [
          announcementTranslation(SUPPORTED_LANGUAGES.EN, "Office closure", "Closed on Friday"),
        ],
      }),
    );
    await deliverEmails();

    expect(sentEmailsByRecipient()).toEqual([
      {
        to: polishReader.email,
        subject: "Office closure",
        text: expect.stringContaining("Office closure Closed on Friday Otwórz powiadomienia"),
      },
    ]);
  });

  it("emails only the members of the targeted group", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const member = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const group = await arrangeGroupWithMembers(tenant, [member.id]);

    await createAnnouncementAs(
      tenant,
      author,
      buildAnnouncementBody({ sendEmail: true, groupId: group.id }),
    );
    await deliverEmails();

    expect(emailAdapter.getAllEmails().map(({ to }) => to)).toEqual([member.email]);
  });

  it("sends no email when the author leaves email off, while still notifying in the app", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const student = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);

    const announcement = await createAnnouncementAs(
      tenant,
      author,
      buildAnnouncementBody({ sendEmail: false }),
    );
    await deliverEmails();

    expect(emailAdapter.getAllEmails()).toEqual([]);
    expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual([student.id]);
  });

  it("emails a scheduled announcement only once it is published", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const student = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const announcement = await createAnnouncementAs(
      tenant,
      author,
      buildAnnouncementBody({ sendEmail: true, scheduledAt: getFutureScheduleStep(30) }),
    );

    await deliverEmails();
    expect(emailAdapter.getAllEmails()).toEqual([]);

    await makeScheduledAnnouncementDue(tenant, announcement.id);
    await context.app.get(AnnouncementsSchedulerService).publishDueScheduledAnnouncements();
    await deliverEmails();

    expect(emailAdapter.getAllEmails().map(({ to }) => to)).toEqual([student.email]);
  });
});
