import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ref, reactive, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createI18n } from 'vue-i18n';
import PcieTopology from '@/views/HardwareStatus/PcieTopology/PcieTopology.vue';
import {
  mergeWithPageItems,
  getPageHandler,
} from '@/components/ContextMenu/contextMenuRegistry';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

const startLoaderMock = vi.fn();
const endLoaderMock = vi.fn();

vi.mock('@/components/Composables/useLoadingBarComposable', () => ({
  default: () => ({
    startLoader: startLoaderMock,
    endLoader: endLoaderMock,
  }),
}));

// Mock store modules to avoid real pinia store actions
// Reactive so watchers on isInPhypStandby react to changes made in tests
const mockGlobalStore = reactive({
  getBootProgress: vi.fn().mockResolvedValue(undefined),
  isInPhypStandby: true,
  isServiceUser: true,
});

const mockPcieTopologyStore = {
  entriesGetter: [
    {
      id: 'link-1',
      resetLinkAvailable: true,
      resetLinkUri: '/redfish/v1/Systems/system/Reset',
      parentId: 'root',
      linkStatus: 'Operational',
      localPortLocation: ['Port 1'],
      remotePortLocation: ['Port 2'],
      linkPropertiesSpeed: '16 GT/s',
      linkPropertiesWidth: 'x16',
      linkPropertiesType: 'PCIe',
      pcieBridge: 'Bridge 1',
      cableLength: '1m',
      cablePartNumber: ['PN12345'],
      cableStatus: 'OK',
      cableType: 'Copper',
      ioSlots: [],
    },
  ],
  refreshPage: vi.fn().mockResolvedValue(undefined),
  getTopologyScreen: vi.fn().mockResolvedValue(undefined),
  savePcie: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/store', () => ({
  default: {
    GlobalStore: () => mockGlobalStore,
    PcieTopologyStore: () => mockPcieTopologyStore,
  },
}));

// Mock usePcieTopology so entries comes from mockPcieTopologyStore
vi.mock('@/api/composables/usePcieTopology', () => ({
  usePcieTopology: () => ({
    entries: ref(mockPcieTopologyStore.entriesGetter),
    refreshTopology: mockPcieTopologyStore.refreshPage,
    saveTopology: mockPcieTopologyStore.savePcie,
  }),
}));

// Power on context menu dependencies
const mockIsOperationInProgress = ref(false);

const powerMocks = vi.hoisted(() => ({
  serverStatus: { value: 'off' },
  bmc: {
    value: { powerState: 'On', statusState: 'Enabled', health: 'OK' },
  },
  serverPowerOn: vi.fn(),
  refetchSystem: vi.fn(),
}));

vi.mock('@/api/composables/useServerPowerOperations', () => ({
  useServerSystemInfo: () => ({
    serverStatus: powerMocks.serverStatus,
    refetchSystem: powerMocks.refetchSystem,
  }),
  useServerBmcInfo: () => ({ bmc: powerMocks.bmc }),
  useServerPowerControl: () => ({
    isOperationInProgress: mockIsOperationInProgress,
    serverPowerOn: powerMocks.serverPowerOn,
  }),
}));

const mockToasts = vi.hoisted(() => ({
  successToast: vi.fn(),
  errorToast: vi.fn(),
  infoToast: vi.fn(),
  warningToast: vi.fn(),
}));

vi.mock('@/components/Composables/useToastComposable', () => ({
  default: () => mockToasts,
}));

// ---------------------------------------------------------------------------
// Mount helper
// ---------------------------------------------------------------------------

function mountPcieTopology() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const pinia = createPinia();
  setActivePinia(pinia);

  const i18n = createI18n({
    legacy: false,
    locale: 'en-US',
    messages: {
      'en-US': {
        global: {
          contextMenu: {
            expandAll: 'Expand all',
            collapseAll: 'Collapse all',
          },
        },
        pagePcieTopology: {
          contextMenu: {
            powerOn: 'Power on server',
            powerOnSuccess: 'Power on completed successfully',
          },
          id: 'ID',
          parentId: 'Parent ID',
          linkStatus: 'Link Status',
          localPortLocation: 'Local Port Location',
          remotePortLocation: 'Remote Port Location',
          savePcieTopology: 'Save PCIe topology',
        },
      },
    },
  });

  return mount(PcieTopology, {
    global: {
      plugins: [pinia, [VueQueryPlugin, { queryClient }], i18n],
      mocks: {
        $t: (key) => key,
      },
      stubs: {
        PageTitle: true,
        Search: true,
        TableCellCount: true,
        TableFilter: true,
        ModalReset: true,
        ModalLeds: true,
        BContainer: { template: '<div><slot /></div>' },
        BRow: { template: '<div><slot /></div>' },
        BCol: { template: '<div><slot /></div>' },
        BButton: { template: '<button><slot /></button>' },
        BFormGroup: { template: '<div><slot /></div>' },
        BFormSelect: { template: '<select><slot /></select>' },
        BPagination: { template: '<div>Pagination</div>' },
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PcieTopology.vue', () => {
  let wrappers = [];

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsOperationInProgress.value = false;
    wrappers = [];
  });

  afterEach(() => {
    wrappers.forEach((w) => w.unmount());
    wrappers = [];
  });

  function createWrapper() {
    const wrapper = mountPcieTopology();
    wrappers.push(wrapper);
    return wrapper;
  }

  it('renders without errors', () => {
    const wrapper = createWrapper();
    expect(wrapper.exists()).toBe(true);
  });

  it('renders page title', () => {
    const wrapper = createWrapper();
    expect(wrapper.findComponent({ name: 'PageTitle' }).exists()).toBe(true);
  });

  it('renders search input component', () => {
    const wrapper = createWrapper();
    expect(wrapper.findComponent({ name: 'Search' }).exists()).toBe(true);
  });

  it('renders the PCIe topology table', () => {
    const wrapper = createWrapper();
    expect(wrapper.find('#table-pcie-topology').exists()).toBe(true);
  });

  it('populates filteredEntries from the store', async () => {
    const wrapper = createWrapper();
    await nextTick();
    expect(wrapper.vm.filteredEntries).toHaveLength(1);
    expect(wrapper.vm.filteredEntries[0].id).toBe('link-1');
  });

  it('client-side pagination is initialized', async () => {
    const wrapper = createWrapper();
    await nextTick();
    expect(wrapper.vm.pagination).toBeDefined();
    expect(wrapper.vm.pagination.paginatedData.value).toHaveLength(1);
  });

  it('triggers startLoader on mount if in phyp standby', async () => {
    createWrapper();
    await flushPromises();
    expect(startLoaderMock).toHaveBeenCalled();
  });

  it('registers Save PCIe topology context menu item and reflects disabled state', async () => {
    let resolveRefresh;
    mockPcieTopologyStore.refreshPage.mockImplementation(
      () =>
        new Promise((res) => {
          resolveRefresh = res;
        }),
    );

    const wrapper = createWrapper();
    const commonItems = [{ key: 'selectAll', label: 'Select all' }];

    // Flush promises so getBootProgress resolves and triggers checkIfInPhypStandby -> refreshPage
    await flushPromises();

    // While refresh is pending, isBusy is true -> context menu item should be disabled
    let merged = mergeWithPageItems(commonItems);
    let saveItem = merged.find((item) => item.key === 'savePcieTopology');
    expect(saveItem).toBeDefined();
    expect(saveItem.label).toBe('Save PCIe topology');
    expect(saveItem.disabled).toBe(true);

    // When refresh finishes, isBusy becomes false -> context menu item should be enabled
    expect(resolveRefresh).toBeDefined();
    resolveRefresh();
    await flushPromises();

    merged = mergeWithPageItems(commonItems);
    saveItem = merged.find((item) => item.key === 'savePcieTopology');
    expect(saveItem.disabled).toBe(false);

    // Calling the handler executes saveTopology
    const handler = getPageHandler('savePcieTopology');
    expect(handler).toBeDefined();
    handler();
    expect(mockPcieTopologyStore.savePcie).toHaveBeenCalled();

    wrapper.unmount();
    merged = mergeWithPageItems(commonItems);
    expect(merged.find((item) => item.key === 'savePcieTopology')).toBeUndefined();
  });

  it('registers Power on server context menu item enabled only when server is off', async () => {
    const commonItems = [{ key: 'selectAll', label: 'Select all' }];
    powerMocks.serverStatus.value = 'off';
    const wrapper = createWrapper();
    await flushPromises();

    let item = mergeWithPageItems(commonItems).find(
      (i) => i.key === 'powerOnServer',
    );
    expect(item).toBeDefined();
    expect(item.label).toBe('Power on server');
    expect(item.disabled).toBe(false);

    wrapper.unmount();
    powerMocks.serverStatus.value = 'on';
    const wrapperOn = createWrapper();
    await flushPromises();
    item = mergeWithPageItems(commonItems).find(
      (i) => i.key === 'powerOnServer',
    );
    expect(item.disabled).toBe(true);

    wrapperOn.unmount();
    expect(
      mergeWithPageItems(commonItems).find((i) => i.key === 'powerOnServer'),
    ).toBeUndefined();
    powerMocks.serverStatus.value = 'off';
  });

  it('opens the confirmation modal from the Power on handler', async () => {
    powerMocks.serverStatus.value = 'off';
    const wrapper = createWrapper();
    await flushPromises();

    getPageHandler('powerOnServer')();
    expect(wrapper.vm.isPowerOnModalOpen).toBe(true);
  });

  it('powers on the server and disables the item after confirmation', async () => {
    powerMocks.serverStatus.value = 'off';
    powerMocks.serverPowerOn.mockResolvedValue(true);
    const wrapper = createWrapper();
    await flushPromises();

    wrapper.vm.onPowerOnConfirm();
    await flushPromises();

    expect(powerMocks.serverPowerOn).toHaveBeenCalled();
    expect(mockToasts.infoToast).toHaveBeenCalled();
    const item = mergeWithPageItems([]).find((i) => i.key === 'powerOnServer');
    expect(item.disabled).toBe(true);
  });

  describe('power on completion', () => {
    beforeEach(() => {
      powerMocks.serverStatus.value = 'off';
      powerMocks.serverPowerOn.mockImplementation(async () => {
        mockIsOperationInProgress.value = true;
        return true;
      });
    });

    afterEach(() => {
      mockGlobalStore.isInPhypStandby = true;
    });

    async function confirmPowerOn() {
      const wrapper = createWrapper();
      await flushPromises();
      wrapper.vm.onPowerOnConfirm();
      await flushPromises();
      return wrapper;
    }

    it('shows the success toast only after the operation finished and PHYP standby is reached', async () => {
      mockGlobalStore.isInPhypStandby = false;
      await confirmPowerOn();

      // Operation finishes: system resource is refetched, no toast yet
      mockIsOperationInProgress.value = false;
      await flushPromises();
      expect(powerMocks.refetchSystem).toHaveBeenCalledTimes(1);
      expect(mockToasts.successToast).not.toHaveBeenCalled();

      // Boot progress reaches PHYP standby
      mockGlobalStore.isInPhypStandby = true;
      await flushPromises();
      expect(mockToasts.successToast).toHaveBeenCalledTimes(1);

      // The message is shown only once
      mockGlobalStore.isInPhypStandby = false;
      await flushPromises();
      mockGlobalStore.isInPhypStandby = true;
      await flushPromises();
      expect(mockToasts.successToast).toHaveBeenCalledTimes(1);
    });

    it('waits for the operation to finish even if PHYP standby is reached first', async () => {
      mockGlobalStore.isInPhypStandby = false;
      await confirmPowerOn();

      mockGlobalStore.isInPhypStandby = true;
      await flushPromises();
      expect(mockToasts.successToast).not.toHaveBeenCalled();

      mockIsOperationInProgress.value = false;
      await flushPromises();
      expect(mockToasts.successToast).toHaveBeenCalledTimes(1);
    });

    it('does not show the success toast while the system is not in PHYP standby', async () => {
      mockGlobalStore.isInPhypStandby = false;
      await confirmPowerOn();

      mockIsOperationInProgress.value = false;
      await flushPromises();
      expect(mockToasts.successToast).not.toHaveBeenCalled();
    });
  });

  it('does not show the success toast when the request fails', async () => {
    powerMocks.serverStatus.value = 'off';
    powerMocks.serverPowerOn.mockImplementation(async () => {
      mockIsOperationInProgress.value = true;
      throw new Error('fail');
    });
    const wrapper = createWrapper();
    await flushPromises();

    wrapper.vm.onPowerOnConfirm();
    await flushPromises();
    mockIsOperationInProgress.value = false;
    await flushPromises();

    expect(mockToasts.successToast).not.toHaveBeenCalled();
  });

  it('re-enables the Power on item and shows an error when the request fails', async () => {
    powerMocks.serverStatus.value = 'off';
    powerMocks.serverPowerOn.mockRejectedValue(new Error('fail'));
    const wrapper = createWrapper();
    await flushPromises();

    wrapper.vm.onPowerOnConfirm();
    await flushPromises();

    expect(mockToasts.errorToast).toHaveBeenCalled();
    const item = mergeWithPageItems([]).find((i) => i.key === 'powerOnServer');
    expect(item.disabled).toBe(false);
  });

  it('shows an error and does not power on when the BMC is not ready', async () => {
    powerMocks.serverStatus.value = 'off';
    powerMocks.bmc.value = {
      powerState: 'Off',
      statusState: 'Enabled',
      health: 'OK',
    };
    const wrapper = createWrapper();
    await flushPromises();

    wrapper.vm.onPowerOnConfirm();
    await flushPromises();

    expect(powerMocks.serverPowerOn).not.toHaveBeenCalled();
    expect(mockToasts.errorToast).toHaveBeenCalled();
    powerMocks.bmc.value = {
      powerState: 'On',
      statusState: 'Enabled',
      health: 'OK',
    };
  });

  it('does not register Save PCIe topology context menu item when not a service user', async () => {
    mockGlobalStore.isServiceUser = false;
    const wrapper = createWrapper();
    await flushPromises();

    const commonItems = [{ key: 'selectAll', label: 'Select all' }];
    const merged = mergeWithPageItems(commonItems);
    expect(merged.find((item) => item.key === 'savePcieTopology')).toBeUndefined();

    mockGlobalStore.isServiceUser = true;
    wrapper.unmount();
  });
});
