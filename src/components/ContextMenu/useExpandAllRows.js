import { onBeforeUnmount, ref, toValue, watch, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import useContextMenu from './useContextMenu';

// "Expand all / Collapse all" for pages with expandable table rows. It always
// applies to EVERY table on the page, never to a selection of tables.
//
// Page (once, from setup()):
//   useExpandAllContextMenu();
// Each table on the page (once, from its setup()). `rows` is ALL the rows of
// the table (array/ref/getter), not only the current page of a paginated
// table:
//   useExpandableRows(rows);

// Shared by the page and its tables. Only one page is mounted at a time.
const allRowsExpanded = ref(false);

const toggleAllRows = () => {
  allRowsExpanded.value = !allRowsExpanded.value;
};

// The shared state, for a page that needs it directly: building its own menu
// item (a page with a local <context-menu>) or loading row details lazily.
// Call it from setup(). The state is reset when the page unmounts so it is not
// carried over to the next page.
export const useExpandAllState = () => {
  onBeforeUnmount(() => {
    allRowsExpanded.value = false;
  });
  return { allRowsExpanded, toggleAllRows };
};

// Adds the Expand all / Collapse all item to the page's context menu.
export const useExpandAllContextMenu = () => {
  const { t } = useI18n();
  useExpandAllState();

  useContextMenu({
    items: computed(() => [
      {
        key: 'expandAll',
        label: allRowsExpanded.value
          ? t('global.contextMenu.collapseAll')
          : t('global.contextMenu.expandAll'),
      },
    ]),
    handlers: { expandAll: toggleAllRows },
  });
};

// Makes a table follow the page's Expand all / Collapse all state. Tables that
// mount later (tabs) start in the current state, and rows that arrive on a
// refetch stay expanded while "expand all" is on.
export const useExpandableRows = (rows) => {
  const apply = (expand) => {
    toValue(rows)?.forEach((row) => {
      // _showDetails is the Bootstrap Vue Next flag that controls the
      // #row-details slot. toggleDetails drives the chevron rotation class.
      row._showDetails = expand;
      row.toggleDetails = expand;
    });
  };

  watch(allRowsExpanded, apply);
  watch(
    () => toValue(rows),
    () => {
      if (allRowsExpanded.value) apply(true);
    },
    { immediate: true },
  );
};
