<template>
  <BContainer fluid="xl">
    <page-title :title="$t('appPageTitle.auditLogs')" />

    <div class="section-divider mb-4 mt-4"></div>
    <BRow class="align-items-start">
      <BCol sm="8" xl="6" class="d-sm-flex align-items-end mb-4 searchStyle">
        <search
          :placeholder="$t('pageAuditLogs.table.searchLogs')"
          @change-search="onChangeSearch"
          @clear-search="onClearSearch"
        />
        <div class="ml-sm-4 margin-style">
          <table-cell-count
            :filtered-items-count="filteredRows"
            :total-number-of-cells="allLogs.length"
          ></table-cell-count>
        </div>
      </BCol>
      <BCol sm="8" md="7" xl="6">
        <table-date-filter @change="onChangeDateTimeFilter" />
      </BCol>
    </BRow>
    <BRow>
      <BCol class="text-right">
        <BButton
          :variant="allLogs.length === 0 ? 'light' : 'primary'"
          :class="{ disabled: allLogs.length === 0 }"
          @click="downloadEventLogs('all')"
        >
          <icon-download /> {{ $t('global.action.downloadAll') }}
        </BButton>
      </BCol>
    </BRow>

    <BRow>
      <BCol>
        <BTable
          id="table-audit-logs"
          ref="table"
          responsive="md"
          selectable
          no-select-on-click
          sort-icon-left
          hover
          no-sort-reset
          sticky-header="75vh"
          sort-by="date"
          :sort-desc="true"
          show-empty
          :fields="fields"
          :items="paginatedLogs"
        >
          <!-- Expand chevron icon -->
          <template #cell(expandRow)="row">
            <BButton
              variant="link"
              :data-test-id="`audit-log-expand-${row.index}`"
              :aria-label="expandRowLabel"
              :title="expandRowLabel"
              :class="
                row.item.toggleDetails
                  ? 'rotateSvg btn-icon-only'
                  : 'btn-icon-only'
              "
              @click="toggleRow(row)"
            >
              <icon-chevron />
            </BButton>
          </template>

          <template #row-details="{ item }">
            <BContainer fluid class="expanded-row">
              <BRow>
                <BCol>
                  <dl>
                    <!-- Id -->
                    <dt>{{ $t('pageAuditLogs.table.id') }}:</dt>
                    <dd>{{ dataFormatter(item.auditId) }}</dd>
                  </dl>
                  <dl>
                    <!-- Message -->
                    <dt>{{ $t('pageAuditLogs.table.message') }}:</dt>
                    <dd>
                      {{ dataFormatter(item.message) }}
                    </dd>
                  </dl>
                </BCol>
              </BRow>
            </BContainer>
          </template>
          <!-- Date column -->
          <template #cell(date)="{ value }">
            <p class="mb-0">{{ $filters.formatDate(value) }}</p>
            <p class="mb-0">{{ $filters.formatTime(value) }}</p>
          </template>
          <template #empty>
            <span v-if="isBusy">
              {{ $t('global.table.loading') }}
            </span>
            <span v-else-if="searchFilterInput">
              {{ $t('global.table.emptySearchMessage') }}
            </span>
            <span v-else>
              {{ $t('global.table.emptyMessage') }}
            </span>
          </template>
        </BTable>
      </BCol>
    </BRow>

    <!-- Table pagination -->
    <BRow>
      <BCol sm="6">
        <BFormGroup
          class="table-pagination-select"
          :label="$t('global.table.itemsPerPage')"
          label-for="pagination-items-per-page"
        >
          <BFormSelect
            id="pagination-items-per-page"
            v-model="itemPerPage"
            :options="itemsPerPageOptions"
          />
        </BFormGroup>
      </BCol>
      <BCol sm="6">
        <BPagination
          v-model="currentPageNo"
          class="b-pagination"
          :tabindex="currentPageNo - 1"
          first-number
          last-number
          :per-page="itemPerPage === 0 ? filteredLogs.length || 1 : itemPerPage"
          :total-rows="filteredRows"
          aria-controls="table-audit-logs"
        />
      </BCol>
    </BRow>
  </BContainer>
</template>

<script setup>
import { ref, onMounted, computed, onBeforeMount, watch } from 'vue';
import i18n from '@/i18n';
import IconDownload from '@carbon/icons-vue/es/download/20';
import IconChevron from '@carbon/icons-vue/es/chevron--down/20';
import PageTitle from '@/components/Global/PageTitle.vue';
import useTableFilterComposable from '@/components/Composables/useTableFilterComposable';
import Search from '@/components/Global/Search.vue';
import usePaginationComposable from '@/components/Composables/usePaginationComposable';
import useToast from '@/components/Composables/useToastComposable';
import useDataFormatterGlobal from '@/components/Composables/useDataFormatterGlobal';
import TableDateFilter from '@/components/Global/TableDateFilter.vue';
import useTableRowExpandComposable from '@/components/Composables/useTableRowExpandComposable';
import { usePaginatedData } from '@/api/composables/shared/usePaginatedData';
import { usePageLoadingBar } from '@/components/Composables/usePageLoadingBar';
import eventBus from '@/eventBus';
import { useAuditLogs } from '@/api/composables/useAuditLogs';
import {
  useContextMenu,
  useExpandAllContextMenu,
  useExpandableRows,
} from '@/components/ContextMenu';

const { perPage, itemsPerPageOptions } = usePaginationComposable();
const { successToast, infoToast, errorToast } = useToast();
const { dataFormatter } = useDataFormatterGlobal();
const { expandRowLabel, toggleRowDetails } = useTableRowExpandComposable();
const { getFilteredTableData, getFilteredTableDataByDate } =
  useTableFilterComposable();

// Use the audit logs composable
const {
  auditLogs,
  isLoading,
  isFetching,
  refetch,
  downloadAuditLog,
  isDownloading,
} = useAuditLogs();

// Context menu: Expand all / Collapse all (all rows of the table)
useExpandAllContextMenu();
useExpandableRows(auditLogs);

// Context menu: Download all action
useContextMenu({
  items: computed(() => [
    {
      key: 'downloadAll',
      label: i18n.global.t('global.action.downloadAll'),
      disabled: allLogs.value.length === 0,
    },
  ]),
  handlers: {
    downloadAll: () => {
      if (allLogs.value.length === 0) return;
      downloadEventLogs('all');
    },
  },
});

const { startLoader, endLoader } = usePageLoadingBar(isFetching);

const itemPerPage = ref(perPage);
const isBusy = ref(true);
const fields = ref([
  {
    key: 'expandRow',
    label: '',
    tdClass: 'table-row-expand',
    thAttr: { scope: 'col' },
    tdAttr: { scope: null },
  },
  {
    key: 'date',
    label: i18n.global.t('pageAuditLogs.table.eventTimeStamp'),
    thAttr: { scope: 'col' },
    tdAttr: { scope: null },
  },
  {
    key: 'operation',
    label: i18n.global.t('pageAuditLogs.table.op'),
    thAttr: { scope: 'col' },
    tdAttr: { scope: null },
  },
  {
    key: 'account',
    label: i18n.global.t('pageAuditLogs.table.acct'),
    thAttr: { scope: 'col' },
    tdAttr: { scope: null },
  },
  {
    key: 'addr',
    label: i18n.global.t('pageAuditLogs.table.addr'),
    thAttr: { scope: 'col' },
    tdAttr: { scope: null },
  },
  {
    key: 'res',
    label: i18n.global.t('pageAuditLogs.table.res'),
    thAttr: { scope: 'col' },
    tdAttr: { scope: null },
  },
]);
const searchFilterInput = ref('');
const activeFilters = ref([]);
const filterStartDate = ref(null);
const filterEndDate = ref(null);
const expandColumn = ref(['auditId', 'message']);

// Keep isBusy in sync with loading state for the table empty-slot spinner
watch(
  isLoading,
  (loading) => {
    isBusy.value = loading;
  },
  { immediate: true },
);

onMounted(async () => {
  await refetch();
});

onBeforeMount(() => {
  eventBus.on('change', ({ fromDate, toDate }) => {
    filterStartDate.value = fromDate;
    filterEndDate.value = toDate;
  });
});

const filteredLogsByDate = computed(() => {
  return getFilteredTableDataByDate(
    auditLogs.value,
    filterStartDate.value,
    filterEndDate.value,
  );
});
const filteredLogs = computed(() => {
  if (!filteredLogsByDate.value) return [];
  let data = getFilteredTableData(
    filteredLogsByDate.value,
    activeFilters.value,
  );
  if (searchFilterInput.value) {
    const search = searchFilterInput.value.toLowerCase();
    const allowedKeys = fields.value.map((item) => item.key);
    data = data.filter((item) => {
      const searchableFields = [
        ...allowedKeys.filter((key) => key in item).map((key) => item[key]),
        ...expandColumn.value.map((key) => item[key]),
      ];
      return searchableFields.some((field) =>
        String(field || '')
          .toLowerCase()
          .includes(search),
      );
    });
  }
  return data;
});
const allLogs = computed(() => auditLogs.value);

// ── Client-side pagination via usePaginatedData ───────────────────────────────
const pagination = usePaginatedData({
  data: filteredLogs,
  pageSize: itemPerPage.value,
  initialPage: 1,
});

watch(itemPerPage, (newSize) => {
  pagination.pageSize.value = newSize;
});

const paginatedLogs = pagination.paginatedData;
const currentPageNo = pagination.currentPage;
const filteredRows = pagination.totalItems;

const onChangeDateTimeFilter = ({ fromDate, toDate }) => {
  filterStartDate.value = fromDate;
  filterEndDate.value = toDate;
};
function onChangeSearch(event) {
  searchFilterInput.value = event;
}
const onClearSearch = () => {
  searchFilterInput.value = '';
};
const toggleRow = (row) => {
  row.item.toggleDetails = !row.item.toggleDetails;
  toggleRowDetails(row);
};
const downloadFile = (data) => {
  const decodedData = atob(data);
  let date = new Date();
  date =
    date.toISOString().slice(0, 10) +
    '_' +
    date.toString().split(':').join('-').split(' ')[4];
  let fileName;
  fileName = 'audit_logs_' + date;
  var element = document.createElement('a');
  element.setAttribute(
    'href',
    'data:text/plain;charset=utf-8,' + encodeURIComponent(decodedData),
  );
  element.setAttribute('download', fileName);
  element.style.display = 'none';
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
};
const downloadEventLogs = async (value) => {
  const auditLogsData = [];
  infoToast(i18n.global.t('pageAuditLogs.toast.infoStartDownload'));
  if (value === 'all') {
    startLoader();
    try {
      const uri = allLogs.value[0]?.additionalDataUri;
      if (!uri) {
        throw new Error('No additional data URI available');
      }
      const response = await downloadAuditLog(uri);
      auditLogsData.push(response);
      downloadFile(auditLogsData);
      successToast(i18n.global.t('pageAuditLogs.toast.successStartDownload'));
    } catch (error) {
      console.error(error);
      errorToast(i18n.global.t('pageAuditLogs.toast.errorStartDownload'));
    } finally {
      endLoader();
    }
  }
};
</script>

<style lang="scss" scoped>
#table-audit-logs {
  td .btn-link {
    width: auto !important;
  }
}
.text-right {
  text-align: right;
}
.searchStyle {
  height: 74px;
  top: 22px;
  position: relative;
}
.margin-style {
  margin-bottom: 23px;
  margin-left: 1.5rem;
}
.container-fluid {
  width: calc(100% - 90px);
}
.rotateSvg {
  svg {
    transform: rotate(180deg);
  }
}
</style>
