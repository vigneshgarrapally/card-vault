/** Jest stand-in: the native module isn't there under Jest. Tests can override any of these. */
export const setNotificationHandler = jest.fn();
export const useLastNotificationResponse = jest.fn(() => null);
export const clearLastNotificationResponse = jest.fn();
export const getPermissionsAsync = jest.fn(() =>
  Promise.resolve({ granted: false, canAskAgain: false }),
);
export const requestPermissionsAsync = jest.fn(() => Promise.resolve({ granted: false }));
export const cancelAllScheduledNotificationsAsync = jest.fn(() => Promise.resolve());
export const setNotificationChannelAsync = jest.fn(() => Promise.resolve());
export const scheduleNotificationAsync = jest.fn(() => Promise.resolve('id'));
export const AndroidImportance = { DEFAULT: 3 };
export const SchedulableTriggerInputTypes = { DATE: 'date' };
