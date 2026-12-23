import { includes } from 'lodash';
import stores from '@/store';

export default function useTableFilter() {
  const globalStore = stores.GlobalStore();
  const getFilteredTableData = (tableData = [], filters = []) => {
    const filterItems = filters.reduce((arr, filter) => {
      return [...arr, ...filter.values];
    }, []);

    if (filterItems.length === 0) return tableData;

    return tableData.filter((row) => {
      let returnRow = false;
      for (const { key, values } of filters) {
        const rowProperty = row[key];
        if (rowProperty && includes(values, rowProperty)) {
          returnRow = true;
          break;
        }
      }
      return returnRow;
    });
  };

  const getFilteredTableDataByDate = (
    tableData = [],
    startDate,
    endDate,
    propertyKey = 'date',
  ) => {
    if (!startDate && !endDate) return tableData;

    const isUtcDisplay = globalStore.getIsUtcDisplay;

    let startDateInMs = 0;
    let endDateInMs = Number.POSITIVE_INFINITY;

    if (isUtcDisplay) {
      if (startDate) {
        startDateInMs = Date.UTC(
          startDate.getFullYear(),
          startDate.getMonth(),
          startDate.getDate(),
          0,
          0,
          0,
          0,
        );
      }
      if (endDate) {
        endDateInMs = Date.UTC(
          endDate.getFullYear(),
          endDate.getMonth(),
          endDate.getDate(),
          23,
          59,
          59,
          999,
        );
      }
    } else {
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        startDateInMs = start.getTime();
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        endDateInMs = end.getTime();
      }
    }

    return tableData.filter((row) => {
      const date = row[propertyKey];
      if (!(date instanceof Date)) return false;
      const dateInMs = date.getTime();
      return dateInMs >= startDateInMs && dateInMs <= endDateInMs;
    });
  };

  return {
    getFilteredTableData,
    getFilteredTableDataByDate,
  };
}
