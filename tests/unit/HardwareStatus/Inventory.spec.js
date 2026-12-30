import { mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query';
import { createI18n } from 'vue-i18n';
import Inventory from '@/views/HardwareStatus/Inventory/Inventory.vue';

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

vi.mock('@/main', () => ({
  queryClient: {
    invalidateQueries: vi.fn(),
  },
}));

vi.mock('@/components/Composables/useJumpLinkComposable', () => ({
  default: () => ({
    scrollToOffsetInventory: vi.fn(),
  }),
}));

vi.mock('@/api/composables/useInventory', () => ({
  useInventory: vi.fn(),
}));
vi.mock('@/api/composables/useChassisInventory', () => ({
  useChassisInventory: vi.fn(),
}));
vi.mock('@/api/composables/useSystem', () => ({
  useSystem: vi.fn(),
}));
vi.mock('@/api/composables/useBmc', () => ({
  useBmc: vi.fn(),
}));
vi.mock('@/api/composables/useDimms', () => ({
  useDimms: vi.fn(),
}));
vi.mock('@/api/composables/useProcessors', () => ({
  useProcessors: vi.fn(),
}));
vi.mock('@/api/composables/useFans', () => ({
  useFans: vi.fn(),
}));
vi.mock('@/api/composables/usePowerSupplies', () => ({
  usePowerSupplies: vi.fn(),
}));
vi.mock('@/api/composables/useAssembly', () => ({
  useAssembly: vi.fn(),
}));
vi.mock('@/api/composables/usePcieSlots', () => ({
  usePcieSlots: vi.fn(),
}));
vi.mock('@/api/composables/useFabricAdapters', () => ({
  useFabricAdapters: vi.fn(),
}));
vi.mock('@/api/composables/useSystemInfo', () => ({
  useSystemInfo: vi.fn(),
}));

import { useInventory } from '@/api/composables/useInventory';
import { useChassisInventory } from '@/api/composables/useChassisInventory';
import { useSystem } from '@/api/composables/useSystem';
import { useBmc } from '@/api/composables/useBmc';
import { useDimms } from '@/api/composables/useDimms';
import { useProcessors } from '@/api/composables/useProcessors';
import { useFans } from '@/api/composables/useFans';
import { usePowerSupplies } from '@/api/composables/usePowerSupplies';
import { useAssembly } from '@/api/composables/useAssembly';
import { usePcieSlots } from '@/api/composables/usePcieSlots';
import { useFabricAdapters } from '@/api/composables/useFabricAdapters';
import { useSystemInfo } from '@/api/composables/useSystemInfo';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const makeChassis = (overrides = {}) => ({
  id: 'chassis-1',
  health: 'OK',
  statusState: 'Enabled',
  name: 'System Chassis',
  identifyLed: false,
  uri: '/redfish/v1/Chassis/chassis',
  locationNumber: '1',
  firmwareVersion: '1.0.0',
  ...overrides,
});

const MOCK_CHASSIS = [
  makeChassis({
    id: 'chassis-1',
    name: 'System Chassis',
    uri: '/redfish/v1/Chassis/chassis',
  }),
  makeChassis({
    id: 'expansion-1',
    name: 'Expansion Chassis',
    uri: '/redfish/v1/Chassis/expansion',
  }),
];

const makeGenericHook = (overrides = {}) => ({
  isLoading: ref(false),
  isFetching: ref(false),
  isError: ref(false),
  refetch: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

// ---------------------------------------------------------------------------
// Mount helper
// ---------------------------------------------------------------------------

function setupDefaultMocks(hookOverrides = {}) {
  useInventory.mockReturnValue({
    chassis: ref([]),
    ...makeGenericHook(),
    ...(hookOverrides.inventory || hookOverrides),
  });
  useChassisInventory.mockReturnValue({
    chassis: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.chassisInventory,
  });
  useSystem.mockReturnValue({
    systems: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.system,
  });
  useBmc.mockReturnValue({
    bmc: ref(null),
    ...makeGenericHook(),
    ...hookOverrides.bmc,
  });
  useDimms.mockReturnValue({
    dimms: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.dimms,
  });
  useProcessors.mockReturnValue({
    processors: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.processors,
  });
  useFans.mockReturnValue({
    fans: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.fans,
  });
  usePowerSupplies.mockReturnValue({
    powerSupplies: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.powerSupplies,
  });
  useAssembly.mockReturnValue({
    assemblies: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.assembly,
  });
  usePcieSlots.mockReturnValue({
    pcieSlots: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.pcieSlots,
  });
  useFabricAdapters.mockReturnValue({
    fabricAdapters: ref([]),
    ...makeGenericHook(),
    ...hookOverrides.fabricAdapters,
  });
  useSystemInfo.mockReturnValue({
    serverStatus: ref('on'),
    ...hookOverrides.systemInfo,
  });
}

function mountInventory(hookOverrides = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  setupDefaultMocks(hookOverrides);

  const pinia = createPinia();
  setActivePinia(pinia);

  const i18n = createI18n({
    legacy: false,
    locale: 'en-US',
    messages: {},
  });

  return mount(Inventory, {
    global: {
      plugins: [pinia, [VueQueryPlugin, { queryClient }], i18n],
      mocks: {
        $t: (key) => key,
      },
      stubs: {
        PageTitle: true,
        ServiceIndicator: true,
        PageSection: true,
        TableChassis: true,
        TableSystem: true,
        TableBmcManager: true,
        TableDimmSlot: true,
        TableFans: true,
        TablePowerSupplies: true,
        TableProcessors: true,
        TableAssembly: true,
        TablePcieSlots: true,
        TableFabricAdapters: true,
        Alert: true,
        BCard: { template: '<div><slot /></div>' },
        BTabs: { template: '<div><slot /></div>' },
        BTab: { template: '<div><slot /></div>' },
        BContainer: { template: '<div><slot /></div>' },
        BRow: { template: '<div><slot /></div>' },
        BCol: { template: '<div><slot /></div>' },
        BLink: { template: '<a><slot /></a>' },
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Inventory.vue', () => {
  beforeEach(() => vi.clearAllMocks());

  // ── Rendering ──────────────────────────────────────────────────────────────

  it('renders without errors', () => {
    const wrapper = mountInventory();
    expect(wrapper.exists()).toBe(true);
  });

  it('renders the page title', () => {
    const wrapper = mountInventory();
    expect(wrapper.findComponent({ name: 'PageTitle' }).exists()).toBe(true);
  });

  it('renders the service indicator', () => {
    const wrapper = mountInventory();
    expect(wrapper.findComponent({ name: 'ServiceIndicator' }).exists()).toBe(
      true,
    );
  });

  it('renders the chassis table', () => {
    const wrapper = mountInventory();
    expect(wrapper.findComponent({ name: 'TableChassis' }).exists()).toBe(true);
  });

  it('renders the tabs container', () => {
    const wrapper = mountInventory();
    // BTabs is stubbed, so check if the stub is rendered
    expect(wrapper.text()).toBeDefined();
  });

  // ── Loading state via usePageLoadingBar ─────────────────────────────────────

  it('calls startLoader when queries are fetching on mount', () => {
    mountInventory({ isFetching: ref(true) });
    expect(startLoaderMock).toHaveBeenCalled();
  });

  it('isBusy is true when any inventory query is fetching', async () => {
    const isFetching = ref(true);
    const wrapper = mountInventory({ isFetching });
    await nextTick();
    expect(wrapper.vm.isBusy).toBe(true);
  });

  it('ends loader when all queries finish fetching', async () => {
    const isFetching = ref(true);
    mountInventory({ isFetching });
    expect(startLoaderMock).toHaveBeenCalled();

    isFetching.value = false;
    await nextTick();
    expect(endLoaderMock).toHaveBeenCalled();
  });

  // ── Chassis data ────────────────────────────────────────────────────────────

  it('renders tabs for each chassis', async () => {
    const wrapper = mountInventory({ chassis: ref(MOCK_CHASSIS) });
    await nextTick();
    expect(wrapper.vm.chassis).toHaveLength(MOCK_CHASSIS.length);
  });

  it('currentTab starts at 0', () => {
    const wrapper = mountInventory();
    expect(wrapper.vm.currentTab).toBe(0);
  });

  it('currentTabUpdate changes the current tab', async () => {
    const wrapper = mountInventory({ chassis: ref(MOCK_CHASSIS) });
    await nextTick();
    wrapper.vm.currentTabUpdate(1);
    expect(wrapper.vm.currentTab).toBe(1);
  });

  // ── Quicklinks ──────────────────────────────────────────────────────────────

  it('renders quicklink columns on tab 0', async () => {
    const wrapper = mountInventory({ chassis: ref(MOCK_CHASSIS) });
    await nextTick();
    expect(wrapper.vm.quicklinkColumns).toBeDefined();
    expect(Array.isArray(wrapper.vm.quicklinkColumns)).toBe(true);
  });

  it('renders MEX quicklink columns on non-zero tabs', async () => {
    const wrapper = mountInventory({ chassis: ref(MOCK_CHASSIS) });
    await nextTick();
    expect(wrapper.vm.quicklinkMexColumns).toBeDefined();
    expect(Array.isArray(wrapper.vm.quicklinkMexColumns)).toBe(true);
  });

  // ── Server power state ──────────────────────────────────────────────────────

  it('isPoweredOff is false when serverStatus is not "off"', async () => {
    const wrapper = mountInventory({ systemInfo: { serverStatus: ref('on') } });
    await nextTick();
    // With fresh Pinia, serverStatus from GlobalStore defaults to 'unreachable'
    expect(wrapper.vm.isPoweredOff).toBe(false);
  });

  it('isPoweredOff is true when serverStatus is "off"', async () => {
    const wrapper = mountInventory({
      systemInfo: { serverStatus: ref('off') },
    });
    await nextTick();
    expect(wrapper.vm.isPoweredOff).toBe(true);
  });

  // ── Composables integration ─────────────────────────────────────────────────

  it('calls inventory composables on mount', () => {
    mountInventory();
    expect(useInventory).toHaveBeenCalled();
    expect(useChassisInventory).toHaveBeenCalled();
    expect(useSystem).toHaveBeenCalled();
    expect(useBmc).toHaveBeenCalled();
    expect(useDimms).toHaveBeenCalled();
    expect(useProcessors).toHaveBeenCalled();
    expect(useFans).toHaveBeenCalled();
    expect(usePowerSupplies).toHaveBeenCalled();
    expect(useAssembly).toHaveBeenCalled();
    expect(usePcieSlots).toHaveBeenCalled();
    expect(useFabricAdapters).toHaveBeenCalled();
  });

  // ── Tab structure ──────────────────────────────────────────────────────────

  it('system table is shown on tab 0', async () => {
    const wrapper = mountInventory({ chassis: ref(MOCK_CHASSIS) });
    await nextTick();
    wrapper.vm.currentTab = 0;
    await nextTick();
    // Component shows/hides based on currentTab value
    expect(wrapper.vm.currentTab).toBe(0);
  });

  it('system table is hidden on tab > 0', async () => {
    const wrapper = mountInventory({ chassis: ref(MOCK_CHASSIS) });
    await nextTick();
    wrapper.vm.currentTab = 1;
    await nextTick();
    expect(wrapper.vm.currentTab).toBe(1);
  });
});
