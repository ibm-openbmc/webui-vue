import { computed, ref } from 'vue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query';
import api from '@/store/api';
// @ts-ignore - i18n is a JS module
import i18n from '@/i18n';
// @ts-ignore - useToast is a JS module
import useToast from '@/components/Composables/useToastComposable';
import { RedfishQueryPresets } from './shared/queryConfig';
// @ts-ignore - GlobalConstants.js is a JavaScript module
import { REGEX_MAPPINGS } from '@/utilities/GlobalConstants';

interface FirmwareItem {
  version: string;
  id: string;
  location: string;
  status: string;
}

interface FirmwareInventoryResponse {
  Members?: Array<{ '@odata.id': string }>;
}

interface FirmwareItemResponse {
  Version?: string;
  Id?: string;
  '@odata.id'?: string;
  Status?: {
    Health?: string;
  };
  RelatedItem?: Array<{ '@odata.id': string }>;
}

interface UpdateServiceResponse {
  HttpPushUriOptions?: {
    HttpPushUriApplyTime?: {
      ApplyTime?: string;
    };
  };
}

interface BiosResponse {
  Links?: {
    ActiveSoftwareImage?: {
      '@odata.id': string;
    };
  };
  Attributes?: {
    fw_boot_side_current?: string;
  };
}

interface ManagerResponse {
  Links?: {
    ActiveSoftwareImage?: {
      '@odata.id': string;
    };
  };
}

interface SoftwareImageResponse {
  LowestSupportedVersion?: string;
}

/**
 * Composable for Firmware page - uses VueQuery
 * Provides firmware-specific computed properties and methods
 */
export function useFirmware() {
  const queryClient = useQueryClient();
  const { errorToast, infoToast } = useToast();

  // Step 1 - Phase 1 upload progress (0-100), null when no upload is running
  const uploadProgress = ref<number | null>(null);

  // Fetch BMC active firmware ID
  const {
    data: bmcActiveFirmwareId,
    isLoading: isLoadingBmcActive,
    isFetching: isFetchingBmcActive,
  } = useQuery({
    queryKey: ['redfish', 'managers', 'bmc', 'activeFirmware'],
    queryFn: async (): Promise<string | null> => {
      const response = await api.get<ManagerResponse>(
        '/redfish/v1/Managers/bmc',
      );
      const id = response.data?.Links?.ActiveSoftwareImage?.['@odata.id']
        ?.split('/')
        .pop();
      return id || null;
    },
    ...RedfishQueryPresets.firmware,
  });

  // Fetch Host active firmware ID
  const {
    data: hostActiveFirmwareId,
    isLoading: isLoadingHostActive,
    isFetching: isFetchingHostActive,
  } = useQuery({
    queryKey: ['redfish', 'systems', 'system', 'bios', 'activeFirmware'],
    queryFn: async (): Promise<string | null> => {
      const response = await api.get<BiosResponse>(
        '/redfish/v1/Systems/system/Bios',
      );
      const id = response.data?.Links?.ActiveSoftwareImage?.['@odata.id']
        ?.split('/')
        .pop();
      return id || null;
    },
    ...RedfishQueryPresets.firmware,
  });

  // Fetch firmware boot side
  const {
    data: firmwareBootSide,
    isLoading: isLoadingBootSide,
    isFetching: isFetchingBootSide,
  } = useQuery({
    queryKey: ['redfish', 'systems', 'system', 'bios', 'bootSide'],
    queryFn: async (): Promise<string | null> => {
      const response = await api.get<BiosResponse>(
        '/redfish/v1/Systems/system/Bios',
      );
      return response.data?.Attributes?.fw_boot_side_current || null;
    },
    ...RedfishQueryPresets.firmware,
  });

  // Fetch firmware inventory
  const {
    data: firmwareInventory,
    isLoading: isLoadingInventory,
    isFetching: isFetchingInventory,
    isError,
    error,
    refetch: refetchInventory,
  } = useQuery({
    queryKey: ['redfish', 'updateService', 'firmwareInventory'],
    queryFn: async (): Promise<{
      bmc: FirmwareItem[];
      host: FirmwareItem[];
    }> => {
      const response = await api.get<FirmwareInventoryResponse>(
        '/redfish/v1/UpdateService/FirmwareInventory',
      );
      const members = response.data?.Members || [];

      const promises = members.map((item) =>
        api.get<FirmwareItemResponse>(item['@odata.id']),
      );
      const responses = await Promise.all(promises);

      const bmcFirmware: FirmwareItem[] = [];
      const hostFirmware: FirmwareItem[] = [];

      responses.forEach(({ data }) => {
        const firmwareType = data?.RelatedItem?.[0]?.['@odata.id']
          ?.split('/')
          .pop();
        const item: FirmwareItem = {
          version: data?.Version || '',
          id: data?.Id || '',
          location: data?.['@odata.id'] || '',
          status: data?.Status?.Health || '',
        };

        if (firmwareType === 'bmc') {
          bmcFirmware.push(item);
        } else if (firmwareType === 'Bios') {
          hostFirmware.push(item);
        }
      });

      return { bmc: bmcFirmware, host: hostFirmware };
    },
    ...RedfishQueryPresets.firmware,
  });

  // Fetch update service settings
  const {
    data: applyTime,
    isLoading: isLoadingApplyTime,
    isFetching: isFetchingApplyTime,
  } = useQuery({
    queryKey: ['redfish', 'updateService', 'settings'],
    queryFn: async (): Promise<string | null> => {
      const response = await api.get<UpdateServiceResponse>(
        '/redfish/v1/UpdateService',
      );
      return (
        response.data?.HttpPushUriOptions?.HttpPushUriApplyTime?.ApplyTime ||
        null
      );
    },
    ...RedfishQueryPresets.firmware,
  });

  // Fetch lowest supported firmware version
  const {
    data: lowestSupportedFirmwareVersion,
    isLoading: isLoadingLowestSupported,
    isFetching: isFetchingLowestSupported,
  } = useQuery({
    queryKey: ['redfish', 'managers', 'bmc', 'lowestSupportedVersion'],
    queryFn: async (): Promise<{
      version: string | null;
      showAlert: boolean;
    }> => {
      const managerResponse = await api.get<ManagerResponse>(
        '/redfish/v1/Managers/bmc',
      );
      const imageUrl =
        managerResponse.data?.Links?.ActiveSoftwareImage?.['@odata.id'];

      if (!imageUrl) {
        return { version: null, showAlert: false };
      }

      const imageResponse = await api.get<SoftwareImageResponse>(imageUrl);
      const lowestVersion = imageResponse.data?.LowestSupportedVersion;

      return {
        version: lowestVersion || null,
        showAlert: !!lowestVersion,
      };
    },
    ...RedfishQueryPresets.firmware,
  });

  // Computed: BMC firmware list
  const bmcFirmware = computed(() => firmwareInventory.value?.bmc || []);

  // Computed: Host firmware list
  const hostFirmware = computed(() => firmwareInventory.value?.host || []);

  // Computed: Active BMC firmware
  const activeBmcFirmware = computed(() => {
    return (
      bmcFirmware.value.find(
        (firmware: FirmwareItem) => firmware.id === bmcActiveFirmwareId.value,
      ) || null
    );
  });

  // Computed: Active Host firmware
  const activeHostFirmware = computed(() => {
    return (
      hostFirmware.value.find(
        (firmware: FirmwareItem) => firmware.id === hostActiveFirmwareId.value,
      ) || null
    );
  });

  // Computed: Backup BMC firmware
  const backupBmcFirmware = computed(() => {
    return (
      bmcFirmware.value.find(
        (firmware: FirmwareItem) => firmware.id !== bmcActiveFirmwareId.value,
      ) || null
    );
  });

  // Computed: Backup Host firmware
  const backupHostFirmware = computed(() => {
    return (
      hostFirmware.value.find(
        (firmware: FirmwareItem) => firmware.id !== hostActiveFirmwareId.value,
      ) || null
    );
  });

  // Computed: Is single file upload enabled
  const isSingleFileUploadEnabled = computed(
    () => hostFirmware.value.length === 0,
  );

  // Computed: Loading state (initial load only)
  const isLoading = computed(
    () =>
      isLoadingBmcActive.value ||
      isLoadingHostActive.value ||
      isLoadingBootSide.value ||
      isLoadingInventory.value ||
      isLoadingApplyTime.value ||
      isLoadingLowestSupported.value,
  );

  // Computed: Fetching state (includes background refetches)
  const isFetching = computed(
    () =>
      isFetchingBmcActive.value ||
      isFetchingHostActive.value ||
      isFetchingBootSide.value ||
      isFetchingInventory.value ||
      isFetchingApplyTime.value ||
      isFetchingLowestSupported.value,
  );

  // Mutation: Set apply time to immediate
  const setApplyTimeImmediateMutation = useMutation({
    mutationFn: async (): Promise<void> => {
      const data = {
        HttpPushUriOptions: {
          HttpPushUriApplyTime: {
            ApplyTime: 'Immediate',
          },
        },
      };
      await api.patch('/redfish/v1/UpdateService', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['redfish', 'updateService', 'settings'],
      });
    },
    onError: (error) => {
      console.log('Set apply time error:', error);
      errorToast(i18n.global.t('pageFirmware.toast.errorUploadFirmware'));
    },
  });

  // Mutation: Upload firmware
  const uploadFirmwareMutation = useMutation({
    mutationFn: async (image: File): Promise<any> => {
      // Ensure ApplyTime is set to Immediate
      if (applyTime.value !== 'Immediate') {
        await setApplyTimeImmediateMutation.mutateAsync();
      }

      uploadProgress.value = 0;
      const startTime = Date.now();
      const elapsed = () => `${((Date.now() - startTime) / 1000).toFixed(1)}s`;
      let lastPercent = -1;
      let uploadSentAt: number | undefined;
      let waitingTimer: ReturnType<typeof setInterval> | undefined;

      try {
        const response = await api.post(
          '/redfish/v1/UpdateService/update',
          image,
          {
            headers: { 'Content-Type': 'application/octet-stream' },
            onUploadProgress: (event) => {
              if (!event.total) return;
              const percent = Math.round((event.loaded / event.total) * 100);
              if (percent === lastPercent) return;
              lastPercent = percent;
              uploadProgress.value = percent;
              console.log(`[Step1] Sending to BMC: ${percent}% (${elapsed()})`);

              // All bytes sent; the BMC is now receiving/validating the image
              // and has not responded yet. Log a heartbeat until it does.
              if (percent === 100 && !waitingTimer) {
                uploadSentAt = Date.now();
                // Phase 1 is done, so hide the progress bar
                uploadProgress.value = null;
                infoToast(
                  i18n.global.t(
                    'pageFirmware.toast.updateFirmware.step1Phase1Message',
                  ),
                  {
                    title: i18n.global.t(
                      'pageFirmware.toast.updateFirmware.step1',
                    ),
                    timestamp: true,
                  },
                );
                infoToast(
                  i18n.global.t(
                    'pageFirmware.toast.updateFirmware.step1Phase2Message',
                  ),
                  {
                    title: i18n.global.t(
                      'pageFirmware.toast.updateFirmware.step1',
                    ),
                    timestamp: true,
                  },
                );
                console.log(
                  `[Step1] Upload sent, waiting for BMC response (${elapsed()})`,
                );
                waitingTimer = setInterval(() => {
                  console.log(
                    `[Step1] Still waiting for BMC response (${elapsed()})`,
                  );
                }, 5000);
              }
            },
          },
        );
        const endTime = Date.now();
        const phase1Sec = (
          ((uploadSentAt ?? endTime) - startTime) /
          1000
        ).toFixed(1);
        const phase2Sec = (
          (endTime - (uploadSentAt ?? endTime)) /
          1000
        ).toFixed(1);
        console.log(
          `[Step1] Completed in ${elapsed()} | Phase 1 (upload to 100%): ${phase1Sec}s | Phase 2 (BMC processing): ${phase2Sec}s`,
        );
        return response.data;
      } catch (error) {
        console.log(`[Step1] Upload failed (${elapsed()})`);
        throw error;
      } finally {
        if (waitingTimer) clearInterval(waitingTimer);
        uploadProgress.value = null;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['redfish', 'updateService', 'firmwareInventory'],
      });
      queryClient.invalidateQueries({
        queryKey: ['redfish', 'managers', 'bmc', 'activeFirmware'],
      });
      queryClient.invalidateQueries({
        queryKey: ['redfish', 'systems', 'system', 'bios', 'activeFirmware'],
      });
    },
    onError: (error: any) => {
      console.log('Upload firmware error:', error);
      const errorMsg = error.response?.data?.error?.code;

      if (REGEX_MAPPINGS.resourceAlreadyExists.test(errorMsg)) {
        errorToast(
          i18n.global.t('pageFirmware.toast.errorUploadFirmwareAlreadyExists'),
        );
        return;
      }

      errorToast(i18n.global.t('pageFirmware.toast.errorUpdateFirmware'));
    },
  });

  // Mutation: Switch BMC firmware and reboot
  const switchBmcFirmwareMutation = useMutation({
    mutationFn: async (): Promise<void> => {
      const backupLocation = backupBmcFirmware.value?.location;
      if (!backupLocation) {
        throw new Error('No backup firmware available');
      }

      const data = {
        Links: {
          ActiveSoftwareImage: {
            '@odata.id': backupLocation,
          },
        },
      };

      await api.patch('/redfish/v1/Managers/bmc', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['redfish', 'managers', 'bmc', 'activeFirmware'],
      });
    },
    onError: (error) => {
      console.log('Switch firmware error:', error);
      errorToast(i18n.global.t('pageFirmware.toast.errorSwitchImages'));
    },
  });

  // Helper functions
  const uploadFirmware = async (image: File): Promise<any> => {
    return uploadFirmwareMutation.mutateAsync(image);
  };

  const switchBmcFirmwareAndReboot = async (): Promise<void> => {
    return switchBmcFirmwareMutation.mutateAsync();
  };

  const setApplyTimeImmediate = async (): Promise<void> => {
    return setApplyTimeImmediateMutation.mutateAsync();
  };

  return {
    // Data
    bmcFirmware,
    hostFirmware,
    bmcActiveFirmwareId,
    hostActiveFirmwareId,
    activeBmcFirmware,
    activeHostFirmware,
    backupBmcFirmware,
    backupHostFirmware,
    applyTime,
    firmwareBootSide,
    lowestSupportedFirmwareVersion,
    isSingleFileUploadEnabled,

    // Loading and error states
    isLoading,
    isFetching,
    isError,
    error,

    // Refetch
    refetch: refetchInventory,

    // Mutations
    uploadFirmware,
    switchBmcFirmwareAndReboot,
    setApplyTimeImmediate,
    isUploading: uploadFirmwareMutation.isPending,
    uploadProgress,
    isSwitching: switchBmcFirmwareMutation.isPending,
  };
}
