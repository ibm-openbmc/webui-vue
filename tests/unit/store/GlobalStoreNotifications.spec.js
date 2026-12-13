import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { GlobalStore } from '@/store/modules/GlobalStore.js';

vi.mock('@/store/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: {} }),
    post: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

describe('GlobalStore - Hard Reload / Interrupted Operations', () => {
  const NOTIF_SESSION_KEY = 'notifCentState';

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('shifts active in-progress operations to completed with warning status on store initialization (simulating hard reload)', () => {
    const startTime = Date.now() - 15000;
    const initialSessionState = {
      firmwareSwitchInProgress: false,
      firmwareSwitchStartTime: null,
      firmwareSwitchCurrentStep: 1,
      firmwareUpdateInProgress: false,
      firmwareUpdateStartTime: null,
      firmwareUpdateCurrentStep: 1,
      bmcRebootInProgress: true,
      bmcRebootStartTime: startTime,
      dumpGenerationInProgress: true,
      dumpGenerationStartTime: startTime,
      dumpGenerationType: 'System',
      serverPowerInProgress: false,
      serverPowerStartTime: null,
      serverPowerOperationType: '',
      immediateTestInProgress: false,
      immediateTestStartTime: null,
      lampTestInProgress: false,
      lampTestStartTime: null,
      completedOperations: [
        {
          id: 111,
          type: 'lamp-test',
          title: 'Lamp Test',
          message: 'Lamp test completed',
          status: 'success',
          timestamp: startTime - 10000,
          duration: 3000,
        },
      ],
      notificationsViewed: true,
    };

    sessionStorage.setItem(
      NOTIF_SESSION_KEY,
      JSON.stringify(initialSessionState),
    );

    const pinia = createPinia();
    setActivePinia(pinia);
    const store = GlobalStore();

    // Active flags must be reset
    expect(store.bmcRebootInProgress).toBe(false);
    expect(store.bmcRebootStartTime).toBe(null);
    expect(store.dumpGenerationInProgress).toBe(false);
    expect(store.dumpGenerationStartTime).toBe(null);
    expect(store.hasActiveOperations).toBe(false);

    // Completed operations must contain the shifted operations with warning status
    expect(store.completedOperations.length).toBe(3);

    const dumpOp = store.completedOperations.find(
      (op) => op.type === 'dump-generation',
    );
    expect(dumpOp).toBeDefined();
    expect(dumpOp.status).toBe('warning');
    expect(dumpOp.duration).toBeGreaterThanOrEqual(15000);

    const bmcOp = store.completedOperations.find(
      (op) => op.type === 'bmc-reboot',
    );
    expect(bmcOp).toBeDefined();
    expect(bmcOp.status).toBe('warning');
    expect(bmcOp.duration).toBeGreaterThanOrEqual(15000);

    // Notifications should be marked as unviewed
    expect(store.notificationsViewed).toBe(false);
    expect(store.hasUnviewedNotifications).toBe(true);

    // sessionStorage should be updated
    const saved = JSON.parse(sessionStorage.getItem(NOTIF_SESSION_KEY));
    expect(saved.bmcRebootInProgress).toBe(false);
    expect(saved.dumpGenerationInProgress).toBe(false);
    expect(saved.completedOperations.length).toBe(3);
    expect(saved.notificationsViewed).toBe(false);
  });
});
