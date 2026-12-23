type CourseVersionNumber = { major: number; minor: number };

export const formatCourseVersion = ({ major, minor }: CourseVersionNumber) => `${major}.${minor}`;
