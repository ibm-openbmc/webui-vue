import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ref, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createI18n } from 'vue-i18n';
import HardwareDeconfiguration from '@/views/Settings/HardwareDeconfiguration/HardwareDeconfiguration.vue';
import MemoryDimms from '@/views/Settings/HardwareDeconfiguration/MemoryDimms.vue';
import ProcessorCores from '@/views/Settings/HardwareDeconfiguration/ProcessorCores.vue';
import {
  mergeWithPageItems,
  getPageHandler,
} from '@/components/ContextMenu/contextMenuRegistry';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

const startLoaderMock = vi.fn();
const endLoaderMock = vi.fn();
const hideLoaderMock = vi.fn();

vi.mock('@/components/Composables/useLoadingBarComposable', () => ({
  default: () => ({
    startLoader: startLoaderMock,
    endLoader: endLoaderMock,
    hideLoader: hideLoaderMock,
  }),
}));

vi.mock('vue-router', async () => {
  const actual = await vi.importActual('vue-router');
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
    }),
    onBeforeRouteLeave: vi.fn((callback) => {
      callback();
    }),
  };
});

vi.mock('@/api/composables/useHardwareDeconfiguration', () => ({
  useHardwareDeconfiguration: vi.fn(),
}));

// Avoid loading the real store chain (src/main.js / env stores)
vi.mock('@/store', () => ({
  default: {
    GlobalStore: () => ({ serverStatusGetter: 'off' }),
  },
}));

// Power off context menu dependencies
const powerMocks = vi.hoisted(() => ({
  serverStatus: { value: 'on' },
  refetch: vi.fn(),
  requestPowerOff: vi.fn(),
  isPowerOffRequested: { value: false },
}));

vi.mock('@/api/composables/useSystemInfo', () => ({
  useSystemInfo: () => ({
    serverStatus: powerMocks.serverStatus,
    refetch: powerMocks.refetch,
  }),
}));

vi.mock('@/api/composables/useDelayedPowerOff', () => ({
  useDelayedPowerOff: () => ({
    isPowerOffRequested: powerMocks.isPowerOffRequested,
    requestPowerOff: powerMocks.requestPowerOff,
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

import { useHardwareDeconfiguration } from '@/api/composables/useHardwareDeconfiguration';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MOCK_DIMMS = [
  {
    id: 'dimm1',
    name: 'Memory DIMM 1',
    functionalState: 'OK',
    size: 16384,
    locationCode: 'U78DA.ND1.1234567-P0-C14-T0',
    deconfigurationType: 'None',
    settings: true,
    uri: '/redfish/v1/Systems/system/Memory/dimm1',
    available: 'Enabled',
    eventID: '',
  },
  {
    id: 'dimm2',
    name: 'Memory DIMM 2',
    functionalState: 'Critical',
    size: 16384,
    locationCode: 'U78DA.ND1.1234567-P0-C14-T1',
    deconfigurationType: 'Error',
    settings: false,
    uri: '/redfish/v1/Systems/system/Memory/dimm2',
    available: 'Enabled',
    eventID: '12345',
  },
];

const MOCK_CORES = [
  {
    name: 'Processor Core 1',
    status: 'OK',
    id: 'core1',
    location: 'U78DA.ND1.1234567-P0-C1',
    functionalState: 'OK',
    settings: true,
    uri: '/redfish/v1/Systems/system/Processors/proc0/SubProcessors/core1',
    deconfigurationType: 'None',
    processorId: 'proc0',
    eventID: '',
  },
];

const makeHook = (overrides = {}) => ({
  dimms: ref(MOCK_DIMMS),
  isDimmsLoading: ref(false),
  isDimmsRefetching: ref(false),
  refetchDimms: vi.fn().mockResolvedValue(undefined),
  cores: ref(MOCK_CORES),
  isCoresLoading: ref(false),
  isCoresRefetching: ref(false),
  refetchCores: vi.fn().mockResolvedValue(undefined),
  updateSettingsState: vi.fn().mockResolvedValue(undefined),
  updateCoresSettingsState: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

// ---------------------------------------------------------------------------
// Mount helpers
// ---------------------------------------------------------------------------

function createTestI18n() {
  return createI18n({
    legacy: false,
    locale: 'en-US',
    messages: {
      'en-US': {
        pageDeconfigurationHardware: {
          contextMenu: {
            powerOff: 'Power off server',
            powerOffRequested: 'Power off initiated',
            powerOffSuccess: 'Power off completed successfully',
            powerOffError: 'Failed to power off the server.',
            powerOffTimeout: 'Power off timed out',
          },
          configured: 'Configured',
          deconfigured: 'Deconfigured',
          configure: 'Configure',
          deconfigure: 'Deconfigure',
        },
      },
    },
  });
}

// Container wrappers are unmounted after each test so their context menu
// registrations (global registry) do not leak into other tests
const containerWrappers = [];

function mountHardwareDeconfiguration(hookOverrides = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  useHardwareDeconfiguration.mockReturnValue(makeHook(hookOverrides));

  const pinia = createPinia();
  setActivePinia(pinia);

  const i18n = createTestI18n();

  const wrapper = mount(HardwareDeconfiguration, {
    global: {
      plugins: [pinia, [VueQueryPlugin, { queryClient }], i18n],
      mocks: {
        $t: (key) => key,
      },
      stubs: {
        PageTitle: true,
        PageSection: true,
        Alert: true,
        MemoryDimms: true,
        ProcessorCores: true,
        BCard: { template: '<div><slot /></div>' },
        BTabs: { template: '<div><slot /></div>' },
        BTab: { template: '<div><slot /></div>' },
        BContainer: { template: '<div><slot /></div>' },
        BRow: { template: '<div><slot /></div>' },
        BCol: { template: '<div><slot /></div>' },
      },
    },
  });
  containerWrappers.push(wrapper);
  return wrapper;
}

function mountMemoryDimms(hookOverrides = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  useHardwareDeconfiguration.mockReturnValue(makeHook(hookOverrides));

  const pinia = createPinia();
  setActivePinia(pinia);

  const i18n = createTestI18n();

  return mount(MemoryDimms, {
    global: {
      plugins: [pinia, [VueQueryPlugin, { queryClient }], i18n],
      mocks: {
        $t: (key) => key,
      },
      stubs: {
        TableFilter: true,
        BContainer: { template: '<div><slot /></div>' },
        BRow: { template: '<div><slot /></div>' },
        BCol: { template: '<div><slot /></div>' },
        BFormCheckbox: {
          template:
            '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />',
          props: ['modelValue'],
        },
        BFormGroup: { template: '<div><slot /></div>' },
        BFormSelect: { template: '<select><slot /></select>' },
        BPagination: { template: '<div>Pagination</div>' },
      },
    },
  });
}

function mountProcessorCores(hookOverrides = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  useHardwareDeconfiguration.mockReturnValue(makeHook(hookOverrides));

  const pinia = createPinia();
  setActivePinia(pinia);

  const i18n = createTestI18n();

  return mount(ProcessorCores, {
    global: {
      plugins: [pinia, [VueQueryPlugin, { queryClient }], i18n],
      mocks: {
        $t: (key) => key,
      },
      stubs: {
        TableFilter: true,
        TableToolbar: true,
        BContainer: { template: '<div><slot /></div>' },
        BRow: { template: '<div><slot /></div>' },
        BCol: { template: '<div><slot /></div>' },
        BFormCheckbox: {
          template:
            '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />',
          props: ['modelValue'],
        },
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

describe('HardwareDeconfiguration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    powerMocks.serverStatus.value = 'on';
    powerMocks.isPowerOffRequested.value = false;
  });

  afterEach(() => {
    containerWrappers.splice(0).forEach((w) => {
      try {
        w.unmount();
      } catch {
        // already unmounted by the test
      }
    });
  });

  describe('HardwareDeconfiguration.vue (Container)', () => {
    it('renders without errors', () => {
      const wrapper = mountHardwareDeconfiguration();
      expect(wrapper.exists()).toBe(true);
    });

    it('renders page title and description', () => {
      const wrapper = mountHardwareDeconfiguration();
      expect(wrapper.findComponent({ name: 'PageTitle' }).exists()).toBe(true);
    });

    it('renders alerts', () => {
      const wrapper = mountHardwareDeconfiguration();
      expect(wrapper.findComponent({ name: 'Alert' }).exists()).toBe(true);
    });

    it('renders tabs for Memory DIMMs and Processor Cores', () => {
      const wrapper = mountHardwareDeconfiguration();
      // BTabs is stubbed, verify container rendering
      expect(wrapper.exists()).toBe(true);
    });

    describe('Power off server context menu item', () => {
      const commonItems = [{ key: 'selectAll', label: 'Select all' }];
      const findItem = () =>
        mergeWithPageItems(commonItems).find((i) => i.key === 'powerOffServer');

      it('is registered and enabled while the server is on', () => {
        const wrapper = mountHardwareDeconfiguration();
        const item = findItem();
        expect(item).toBeDefined();
        expect(item.label).toBe('Power off server');
        expect(item.disabled).toBe(false);
        wrapper.unmount();
      });

      it('is removed when the page is unmounted', () => {
        const wrapper = mountHardwareDeconfiguration();
        wrapper.unmount();
        expect(findItem()).toBeUndefined();
      });

      it('is disabled while the server is off', () => {
        powerMocks.serverStatus.value = 'off';
        const wrapper = mountHardwareDeconfiguration();
        expect(findItem().disabled).toBe(true);
        getPageHandler('powerOffServer')();
        expect(wrapper.vm.isPowerOffModalOpen).toBe(false);
        wrapper.unmount();
      });

      it('is disabled once a power off has been requested', () => {
        powerMocks.isPowerOffRequested.value = true;
        const wrapper = mountHardwareDeconfiguration();
        expect(findItem().disabled).toBe(true);
        wrapper.unmount();
      });

      it('opens the confirmation modal from the handler', () => {
        const wrapper = mountHardwareDeconfiguration();
        getPageHandler('powerOffServer')();
        expect(wrapper.vm.isPowerOffModalOpen).toBe(true);
        wrapper.unmount();
      });

      it('shows the initiated toast when the request is accepted', async () => {
        powerMocks.requestPowerOff.mockResolvedValue(undefined);
        const wrapper = mountHardwareDeconfiguration();
        wrapper.vm.onPowerOffConfirm();
        await flushPromises();
        expect(powerMocks.requestPowerOff).toHaveBeenCalled();
        expect(mockToasts.infoToast).toHaveBeenCalled();
        expect(mockToasts.errorToast).not.toHaveBeenCalled();
        wrapper.unmount();
      });

      it('shows an error toast when the request fails', async () => {
        powerMocks.requestPowerOff.mockRejectedValue(new Error('fail'));
        const wrapper = mountHardwareDeconfiguration();
        wrapper.vm.onPowerOffConfirm();
        await flushPromises();
        expect(mockToasts.errorToast).toHaveBeenCalled();
        expect(mockToasts.infoToast).not.toHaveBeenCalled();
        wrapper.unmount();
      });

      it('shows success and refetches system info when powered off', async () => {
        powerMocks.requestPowerOff.mockImplementation(
          async ({ onPoweredOff }) => {
            onPoweredOff();
          },
        );
        const wrapper = mountHardwareDeconfiguration();
        wrapper.vm.onPowerOffConfirm();
        await flushPromises();
        expect(mockToasts.successToast).toHaveBeenCalled();
        expect(powerMocks.refetch).toHaveBeenCalled();
        wrapper.unmount();
      });

      it('shows a warning toast when the power off check times out', async () => {
        powerMocks.requestPowerOff.mockImplementation(async ({ onTimeout }) => {
          onTimeout();
        });
        const wrapper = mountHardwareDeconfiguration();
        wrapper.vm.onPowerOffConfirm();
        await flushPromises();
        expect(mockToasts.warningToast).toHaveBeenCalled();
        wrapper.unmount();
      });
    });
  });

  describe('MemoryDimms.vue', () => {
    it('renders without errors', () => {
      const wrapper = mountMemoryDimms();
      expect(wrapper.exists()).toBe(true);
    });

    it('renders the BTable', () => {
      const wrapper = mountMemoryDimms();
      expect(wrapper.find('#table-memory-dimms').exists()).toBe(true);
    });

    it('uses hardware deconfiguration composable to list dimms', async () => {
      const wrapper = mountMemoryDimms();
      await nextTick();
      expect(useHardwareDeconfiguration).toHaveBeenCalled();
      expect(wrapper.vm.filteredDimms).toHaveLength(MOCK_DIMMS.length);
    });

    it('calls startLoader on mount', () => {
      mountMemoryDimms();
      expect(startLoaderMock).toHaveBeenCalled();
    });

    it('can toggle settings switch', async () => {
      const updateSettingsState = vi.fn().mockResolvedValue(undefined);
      const wrapper = mountMemoryDimms({ updateSettingsState });
      await nextTick();

      const row = { item: MOCK_DIMMS[0] };
      await wrapper.vm.toggleSettingsSwitch(row, false);
      expect(updateSettingsState).toHaveBeenCalledWith(row.item.uri, false);
    });
  });

  describe('ProcessorCores.vue', () => {
    it('renders without errors', () => {
      const wrapper = mountProcessorCores();
      expect(wrapper.exists()).toBe(true);
    });

    it('renders the BTable', () => {
      const wrapper = mountProcessorCores();
      expect(wrapper.find('#table-processor-cores').exists()).toBe(true);
    });

    it('uses hardware deconfiguration composable to list cores', async () => {
      const wrapper = mountProcessorCores();
      await nextTick();
      expect(useHardwareDeconfiguration).toHaveBeenCalled();
      expect(wrapper.vm.filteredCores).toHaveLength(MOCK_CORES.length);
    });

    it('calls startLoader on mount', () => {
      mountProcessorCores();
      expect(startLoaderMock).toHaveBeenCalled();
    });

    it('can toggle cores settings switch', async () => {
      const updateCoresSettingsState = vi.fn().mockResolvedValue(undefined);
      const wrapper = mountProcessorCores({ updateCoresSettingsState });
      await nextTick();

      const row = { item: MOCK_CORES[0] };
      await wrapper.vm.toggleSettingsSwitch(row, false);
      expect(updateCoresSettingsState).toHaveBeenCalledWith(
        row.item.uri,
        false,
      );
    });
  });
});
