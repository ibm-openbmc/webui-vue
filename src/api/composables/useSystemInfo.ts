import { computed } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
// @ts-ignore - i18n.js is a JavaScript module
import i18n from '@/i18n';
// @ts-ignore - useToast is a JS module
import useToast from '@/components/Composables/useToastComposable';
import {
  useRedfishResource,
  useRedfishCollection,
} from './useRedfishCollection';
import { usePatchResource } from './usePatchResource';
import { RedfishQueryPresets } from './shared/queryConfig';
import type { System, EventLog, Manager, ODataId } from '@/types/redfish';

export const HOST_STATE = {
  on: 'xyz.openbmc_project.State.Host.HostState.Running',
  off: 'xyz.openbmc_project.State.Host.HostState.Off',
  error: 'xyz.openbmc_project.State.Host.HostState.Quiesced',
  diagnosticMode: 'xyz.openbmc_project.State.Host.HostState.DiagnosticMode',
};

export const serverStateMapper = (hostState: string): string => {
  switch (hostState) {
    case HOST_STATE.on:
    case 'On': // Redfish PowerState
      return 'on';
    case HOST_STATE.off:
    case 'Off': // Redfish PowerState
      return 'off';
    case HOST_STATE.error:
    case 'Quiesced': // Redfish Status
      return 'error';
    case HOST_STATE.diagnosticMode:
    case 'InTest': // Redfish Status
      return 'diagnosticMode';
    default:
      return 'unreachable';
  }
};

interface EventLogEntry {
  Id: string;
  Severity?: string;
  Resolved?: boolean;
}

const getHealthStatus = (
  events: EventLogEntry[],
  loadedEvents: boolean,
): string => {
  let status = loadedEvents ? 'OK' : '';
  for (const event of events) {
    if (event.Severity === 'Critical' && !event.Resolved) {
      status = 'Critical';
      break;
    } else if (event.Severity === 'Warning' && !event.Resolved) {
      status = 'Warning';
    }
  }
  return status;
};

export interface SystemInfo {
  assetTag: string | null;
  modelType: string;
  serialNumber: string | null;
  serverStatus: string;
  healthStatus: string;
  events: EventLogEntry[];
}

const SYSTEM_INFO_STORAGE_KEY = 'systemInfoCache';

/**
 * Composable for fetching system information and event log health
 * Replaces parts of GlobalStore and EventLogStore with TanStack Query
 * Data is cached in sessionStorage to persist across page reloads
 */
export function useSystemInfo() {
  // Fetch system info using the systemInfo preset
  const {
    data: system,
    isLoading: isSystemLoading,
    isFetching: isSystemFetching,
    error: systemError,
    isError: isSystemError,
    refetch: refetchSystem,
  } = useRedfishResource<System>('/redfish/v1/Systems/system', {
    queryConfig: RedfishQueryPresets.systemInfo,
  });

  // Fetch event logs using the systemInfo preset (same cadence)
  const {
    data: eventLogs,
    isLoading: isEventsLoading,
    isFetching: isEventsFetching,
    error: eventsError,
    isError: isEventsError,
    refetch: refetchEvents,
  } = useRedfishCollection<EventLog>(
    '/redfish/v1/Systems/system/LogServices/EventLog/Entries',
    {
      queryConfig: RedfishQueryPresets.systemInfo,
    },
  );

  const systemData = computed((): SystemInfo | null => {
    if (!system.value) {
      // Check if data exists in sessionStorage first
      const cachedData = sessionStorage.getItem(SYSTEM_INFO_STORAGE_KEY);
      if (cachedData) {
        try {
          return JSON.parse(cachedData);
        } catch (e) {
          sessionStorage.removeItem(SYSTEM_INFO_STORAGE_KEY);
        }
      }
      return null;
    }

    const { AssetTag, Model, PowerState, SerialNumber, Status } = system.value;

    let serverStatus = 'unreachable';
    if (Status?.State === 'Quiesced' || Status?.State === 'InTest') {
      // OpenBMC's host state interface is mapped to 2 Redfish
      // properties "Status""State" and "PowerState". Look first
      // at State for certain cases.
      serverStatus = serverStateMapper(Status.State);
    } else if (PowerState) {
      serverStatus = serverStateMapper(PowerState);
    }

    // Store model type in localStorage for persistence
    if (Model) {
      localStorage.setItem('storedModelType', Model);
    }

    // Process event logs for health status
    const events = eventLogs.value || [];
    const healthStatus = getHealthStatus(events, true);

    const systemInfo: SystemInfo = {
      assetTag: AssetTag || null,
      modelType: Model || localStorage.getItem('storedModelType') || '--',
      serialNumber: SerialNumber || null,
      serverStatus,
      healthStatus,
      events,
    };

    // Store in sessionStorage for persistence across page reloads
    sessionStorage.setItem(SYSTEM_INFO_STORAGE_KEY, JSON.stringify(systemInfo));

    return systemInfo;
  });

  return {
    assetTag: computed(() => systemData.value?.assetTag ?? null),
    modelType: computed(() => systemData.value?.modelType ?? '--'),
    serialNumber: computed(() => systemData.value?.serialNumber ?? null),
    serverStatus: computed(
      () => systemData.value?.serverStatus ?? 'unreachable',
    ),
    healthStatus: computed(() => systemData.value?.healthStatus ?? ''),
    events: computed(() => systemData.value?.events ?? []),
    isLoading: computed(() => isSystemLoading.value || isEventsLoading.value),
    isFetching: computed(
      () => isSystemFetching.value || isEventsFetching.value,
    ),
    error: computed(() => systemError.value || eventsError.value),
    isError: computed(() => isSystemError.value || isEventsError.value),
    refetch: () => {
      refetchSystem();
      refetchEvents();
    },
  };
}

/**
 * Pure helper: true when the given Manager resource describes a passive BMC.
 * Passive BMC: Redundancy[0].ActiveRedundancySet is absent or does not contain
 * '/redfish/v1/Managers/bmc'. Shared by useBmcRole and the router guard.
 */
export function isPassiveBmcManager(manager?: Manager | null): boolean {
  const activeSet = manager?.Redundancy?.[0]?.ActiveRedundancySet;
  if (!activeSet) return true;
  return !activeSet.some(
    (entry: ODataId) => entry['@odata.id'] === '/redfish/v1/Managers/bmc',
  );
}

/**
 * Composable that exposes whether the current BMC is passive.
 *
 * Detection rule (from the Manager GET response Redundancy[0].ActiveRedundancySet):
 *   - ActiveRedundancySet contains '/redfish/v1/Managers/bmc' → Active BMC
 *   - ActiveRedundancySet absent or does not contain it       → Passive BMC
 *
 * The query shares the same TanStack Query cache key as useBmc / useOverviewFirmware
 * (['redfish', 'resource', '/redfish/v1/Managers/bmc']), so no extra network
 * request is made when those composables are also mounted.
 */
export function useBmcRole() {
  const { data: bmcManager, isLoading } = useRedfishResource<Manager>(
    '/redfish/v1/Managers/bmc',
    { queryConfig: RedfishQueryPresets.systemInfo },
  );

  const isPassiveBmc = computed<boolean>(() =>
    isPassiveBmcManager(bmcManager.value),
  );

  return { isPassiveBmc, isLoading };
}

/**
 * Composable for updating asset tag
 * Provides mutation function with automatic cache invalidation
 */
export function useUpdateAssetTag() {
  const queryClient = useQueryClient();
  const { successToast, errorToast } = useToast();
  const { patchResource, isPending, isError, error } = usePatchResource();

  const updateAssetTag = async (
    assetTagData: { AssetTag: string } | string,
  ) => {
    const assetTag =
      typeof assetTagData === 'string' ? assetTagData : assetTagData.AssetTag;

    return patchResource({
      endpoint: '/redfish/v1/Systems/system',
      field: 'AssetTag',
      value: assetTag,
      invalidateQueries: [
        ['redfish', 'system', 'info'],
        ['redfish', 'resource', '/redfish/v1/Systems/system'],
      ],
      onSuccess: () => {
        successToast(i18n.global.t('pageOverview.toast.successSaveAssetTag'));
        // Also clear sessionStorage cache
        sessionStorage.removeItem(SYSTEM_INFO_STORAGE_KEY);
        // Update the cache optimistically
        queryClient.setQueryData(
          ['redfish', 'system', 'info'],
          (old: SystemInfo | undefined) => {
            if (old) {
              return { ...old, assetTag };
            }
            return old;
          },
        );
      },
      onError: (err) => {
        console.log('Asset Tag Error:', err);
        errorToast(i18n.global.t('pageOverview.toast.errorSaveAssetTag'));
      },
    });
  };

  return {
    updateAssetTag,
    updateAssetTagAsync: updateAssetTag,
    isUpdating: isPending,
    isError,
    error,
  };
}
