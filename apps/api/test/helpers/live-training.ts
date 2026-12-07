/** Live trainings start on five-minute steps; returns the step at least `minutesFromNow` ahead. */
export const getFutureScheduleStep = (minutesFromNow: number) => {
  const date = new Date();
  const minutesToNextStep = (5 - (date.getMinutes() % 5)) % 5;

  date.setMinutes(date.getMinutes() + minutesToNextStep + minutesFromNow, 0, 0);

  return date.toISOString();
};
