<template>
  <BContainer fluid="xl">
    <page-title
      :title="$t('appPageTitle.deconfigurationHardware')"
      :description="$t('pageDeconfigurationHardware.description')"
      :link="$t('pageDeconfigurationHardware.link')"
      to="/logs/deconfiguration-records"
      class="hw-deconfig-title"
    />
    <BRow>
      <BCol md="8" xl="6">
        <alert variant="info" class="mb-4">
          <div>
            {{ $t('pageDeconfigurationHardware.alert.message') }}
          </div>
        </alert>
      </BCol>
    </BRow>
    <b-row>
      <b-col md="8" xl="6">
        <alert variant="info" class="mb-4">
          <div>
            {{ $t('pageDeconfigurationHardware.alert.warning') }}
          </div>
        </alert>
      </b-col>
    </b-row>
    <page-section>
      <BRow>
        <BCol>
          <b-card no-body>
            <b-tabs content-class="mt-3" fill>
              <b-tab
                :title="$t('pageDeconfigurationHardware.memoryDimms')"
                data-test-id="hardwareDeconfig-tab-memoryDimms"
              >
                <memory-dimms />
              </b-tab>
              <b-tab
                :title="$t('pageDeconfigurationHardware.processorCores')"
                data-test-id="hardwareDeconfig-tab-processorCores"
              >
                <processor-cores />
              </b-tab>
            </b-tabs>
          </b-card>
        </BCol>
      </BRow>
    </page-section>

    <!-- Power off confirmation (opened from the context menu) -->
    <BModal
      v-model="isPowerOffModalOpen"
      :title="$t('pageDeconfigurationHardware.contextMenu.powerOffModalTitle')"
      ok-variant="danger"
      :ok-title="$t('pageDeconfigurationHardware.contextMenu.powerOff')"
      :cancel-title="$t('global.action.cancel')"
      @ok="onPowerOffConfirm"
    >
      <p>
        {{ $t('pageDeconfigurationHardware.contextMenu.powerOffModalMessage') }}
      </p>
    </BModal>
  </BContainer>
</template>

<script setup>
import PageTitle from '@/components/Global/PageTitle.vue';
import PageSection from '@/components/Global/PageSection.vue';
import useLoadingBar from '@/components/Composables/useLoadingBarComposable';
import useToastComposable from '@/components/Composables/useToastComposable';
import Alert from '@/components/Global/Alert.vue';
import ProcessorCores from './ProcessorCores.vue';
import MemoryDimms from './MemoryDimms.vue';
import { computed, onBeforeMount, ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useContextMenu } from '@/components/ContextMenu';
import { useSystemInfo } from '@/api/composables/useSystemInfo';
import { useDelayedPowerOff } from '@/api/composables/useDelayedPowerOff';

const { t } = useI18n();
const toast = useToastComposable();
const { startLoader, hideLoader } = useLoadingBar();
const { serverStatus, refetch: refetchSystemInfo } = useSystemInfo();

// ── Context menu: power off server ──────────────────────────────────────────
const { isPowerOffRequested, requestPowerOff } = useDelayedPowerOff();
const isPowerOffModalOpen = ref(false);

// Disabled while the server is off, and from the moment a power off has been
// confirmed. After a confirmed power off it stays disabled until the page is
// loaded again; it is enabled back only if the request or the check fails.
const isPowerOffDisabled = computed(
  () => serverStatus.value === 'off' || isPowerOffRequested.value,
);

function onPowerOffConfirm() {
  requestPowerOff({
    onPoweredOff: () => {
      toast.successToast(
        t('pageDeconfigurationHardware.contextMenu.powerOffSuccess'),
      );
      refetchSystemInfo();
    },
    onTimeout: () =>
      toast.warningToast(
        t('pageDeconfigurationHardware.contextMenu.powerOffTimeout'),
      ),
  })
    .then(() =>
      toast.infoToast(
        t('pageDeconfigurationHardware.contextMenu.powerOffRequested'),
      ),
    )
    .catch(() =>
      toast.errorToast(
        t('pageDeconfigurationHardware.contextMenu.powerOffError'),
      ),
    );
}

useContextMenu({
  items: computed(() => [
    {
      key: 'powerOffServer',
      label: t('pageDeconfigurationHardware.contextMenu.powerOff'),
      disabled: isPowerOffDisabled.value,
    },
  ]),
  handlers: {
    powerOffServer: () => {
      if (isPowerOffDisabled.value) return;
      isPowerOffModalOpen.value = true;
    },
  },
});
// ── End context menu ─────────────────────────────────────────────────────────

onBeforeRouteLeave(() => {
  hideLoader();
});

onBeforeMount(() => {
  startLoader();
});
</script>

<style lang="scss" scoped>
.hw-deconfig-title {
  :deep(a) {
    text-decoration: none;
    &:hover {
      text-decoration: underline;
    }
  }
}
</style>
