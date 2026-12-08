import { mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { reactive } from 'vue';
import NotificationPanel from '@/components/AppHeader/NotificationPanel.vue';

const mockGlobalStore = reactive({
  firmwareSwitchInProgress: false,
  firmwareSwitchStartTime: null,
  firmwareSwitchCurrentStep: 1,
  firmwareUpdateInProgress: false,
  firmwareUpdateStartTime: null,
  firmwareUpdateCurrentStep: 1,
  bmcRebootInProgress: false,
  bmcRebootStartTime: null,
  dumpGenerationInProgress: false,
  dumpGenerationStartTime: null,
  dumpGenerationType: '',
  serverPowerInProgress: false,
  serverPowerStartTime: null,
  serverPowerOperationType: '',
  immediateTestInProgress: false,
  immediateTestStartTime: null,
  lampTestInProgress: false,
  lampTestStartTime: null,
  hasActiveOperations: false,
  completedOperations: [],
  hasUnviewedNotifications: false,
  removeCompletedOperation: vi.fn(),
  markNotificationsAsViewed: vi.fn(),
});

vi.mock('@/store', () => ({
  default: {
    GlobalStore: () => mockGlobalStore,
  },
}));

describe('NotificationPanel.vue', () => {
  const createWrapper = () =>
    mount(NotificationPanel, {
      global: {
        mocks: {
          $t: (key) => key,
        },
      },
    });

  beforeEach(() => {
    vi.clearAllMocks();
    mockGlobalStore.firmwareSwitchInProgress = false;
    mockGlobalStore.firmwareUpdateInProgress = false;
    mockGlobalStore.bmcRebootInProgress = false;
    mockGlobalStore.dumpGenerationInProgress = false;
    mockGlobalStore.serverPowerInProgress = false;
    mockGlobalStore.immediateTestInProgress = false;
    mockGlobalStore.lampTestInProgress = false;
    mockGlobalStore.hasActiveOperations = false;
    mockGlobalStore.completedOperations = [];
    mockGlobalStore.hasUnviewedNotifications = false;
  });

  it('renders correctly when there are no active and no completed operations', () => {
    const wrapper = createWrapper();
    expect(wrapper.exists()).toBe(true);
    expect(wrapper.find('.notification-panel').exists()).toBe(true);
    expect(wrapper.find('.no-operations').exists()).toBe(true);
  });

  it('renders interrupted completed operations with warning icon and warning tag', () => {
    mockGlobalStore.completedOperations = [
      {
        id: 12345,
        type: 'bmc-reboot',
        title: 'BMC Reboot',
        message: 'Operation was interrupted by a page reload',
        status: 'warning',
        timestamp: Date.now() - 5000,
        duration: 12000,
      },
      {
        id: 67890,
        type: 'lamp-test',
        title: 'Lamp Test',
        message: 'Lamp test activated successfully',
        status: 'success',
        timestamp: Date.now() - 10000,
        duration: 5000,
      },
    ];

    const wrapper = createWrapper();
    const notifications = wrapper.findAll('.completed-notification');
    expect(notifications.length).toBe(2);

    // First item is interrupted
    const interruptedItem = notifications[0];
    expect(interruptedItem.find('.warning-icon').exists()).toBe(true);
    expect(interruptedItem.find('.success-icon').exists()).toBe(false);
    expect(interruptedItem.find('.warning-tag').exists()).toBe(true);
    expect(interruptedItem.find('.warning-tag').text()).toBe(
      'appHeader.interrupted',
    );
    expect(interruptedItem.find('.notification-title').text()).toBe(
      'BMC Reboot',
    );
    expect(interruptedItem.find('.notification-message').text()).toBe(
      'Operation was interrupted by a page reload',
    );

    // Second item is successful
    const successItem = notifications[1];
    expect(successItem.find('.warning-icon').exists()).toBe(false);
    expect(successItem.find('.success-icon').exists()).toBe(true);
    expect(successItem.find('.warning-tag').exists()).toBe(false);
  });

  it('calls removeCompletedOperation when the close button on an operation is clicked', async () => {
    mockGlobalStore.completedOperations = [
      {
        id: 12345,
        type: 'bmc-reboot',
        title: 'BMC Reboot',
        message: 'Operation was interrupted by a page reload',
        status: 'warning',
        timestamp: Date.now(),
        duration: 1000,
      },
    ];

    const wrapper = createWrapper();
    const closeBtn = wrapper.find(
      '.completed-notification .notification-close',
    );
    expect(closeBtn.exists()).toBe(true);

    await closeBtn.trigger('click');
    expect(mockGlobalStore.removeCompletedOperation).toHaveBeenCalledWith(
      12345,
    );
  });
});
