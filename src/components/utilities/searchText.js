import { format } from 'date-fns';
import stores from '@/store';

/**
 * Returns the date/time text exactly as the tables display it
 * (see `$filters.formatDate` / `$filters.formatTime` in main.js), so that
 * search matches what the user sees instead of the raw Date object.
 */
export const getDateSearchText = (value) => {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return '';
  const isUtcDisplay = stores.GlobalStore().isUtcDisplay;

  if (isUtcDisplay) {
    const time = value.toLocaleTimeString('default', {
      timeZone: 'UTC',
      hourCycle: 'h23',
    });
    return `${value.toISOString().substring(0, 10)} ${time} UTC`;
  }

  const shortTz = value
    .toString()
    .match(/\((.*)\)/)
    ?.pop()
    .replace(/[*a-z ]/g, '');
  const date = format(value, 'yyyy-MM-dd');
  const time = format(value, `HH:mm:ss ('${shortTz ?? ''}' O)`).replace(
    'GMT',
    'UTC',
  );
  return `${date} ${time}`;
};
