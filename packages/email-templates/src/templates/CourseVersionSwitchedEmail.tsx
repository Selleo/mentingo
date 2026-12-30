import { getCourseVersionSwitchedEmailTranslations } from "translations/courseVersionSwitched";

import { BaseEmailTemplate } from "./BaseEmailTemplate";

import { DefaultEmailSettings } from "types";

export type CourseVersionSwitchedProps = {
  courseName: string;
  courseLink: string;
  courseVersion: string;
} & DefaultEmailSettings;

export const CourseVersionSwitchedEmail = ({
  courseName,
  courseLink,
  courseVersion,
  primaryColor,
  companyName,
  language = "en",
}: CourseVersionSwitchedProps) => {
  const { heading, paragraphs, buttonText } = getCourseVersionSwitchedEmailTranslations(
    language,
    courseName,
    courseVersion,
  );

  return BaseEmailTemplate({
    heading,
    paragraphs,
    buttonText,
    buttonLink: courseLink,
    primaryColor,
    companyName,
  });
};

export default CourseVersionSwitchedEmail;
