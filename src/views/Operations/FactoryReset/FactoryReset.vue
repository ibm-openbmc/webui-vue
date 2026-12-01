<template>
  <BContainer fluid="xl">
    <page-title
      :title="$t('appPageTitle.factoryReset')"
      :description="$t('pageFactoryReset.description')"
    />
    <BRow>
      <BCol md="8" xl="6">
        <alert variant="info" class="mb-4">
          <span>
            {{ $t('pageFactoryReset.alert') }}
          </span>
        </alert>
      </BCol>
    </BRow>
    <!-- Reset Form -->
    <BForm id="factory-reset" @submit.prevent="onResetSubmit">
      <BRow>
        <BCol md="8">
          <BFormGroup
            :label="$t('pageFactoryReset.form.resetOptionsLabel')"
            class="mb-4"
          >
            <BFormRadioGroup
              id="factory-reset-options"
              v-model="resetOption"
              role="radio"
              aria-checked="true"
              stacked
            >
              <BFormRadio
                class="mb-1"
                value="resetBios"
                aria-describedby="reset-bios"
                :disabled="serverStatus !== 'off'"
                data-test-id="factoryReset-radio-resetBios"
              >
                {{ $t('pageFactoryReset.form.resetBiosOptionLabel') }}
              </BFormRadio>
              <label id="reset-bios">
                {{ $t('pageFactoryReset.form.resetBiosOptionHelperText') }}
              </label>

              <BFormRadio
                class="mb-1"
                value="resetToDefaults"
                aria-describedby="reset-to-defaults"
                data-test-id="factoryReset-radio-resetToDefaults"
                :disabled="serverStatus !== 'off'"
              >
                {{ $t('pageFactoryReset.form.resetToDefaultsOptionLabel') }}
              </BFormRadio>
              <label id="reset-to-defaults">
                {{
                  $t('pageFactoryReset.form.resetToDefaultsOptionHelperText')
                }}
              </label>
            </BFormRadioGroup>
          </BFormGroup>
          <BButton
            v-b-modal.modal-reset
            type="submit"
            variant="primary"
            :disabled="serverStatus !== 'off' || isResetting"
            data-test-id="factoryReset-button-submit"
          >
            {{ $t('global.action.reset') }}
          </BButton>
        </BCol>
      </BRow>
    </BForm>

    <!-- Modals -->
    <modal-reset :reset-type="resetOption" @ok-confirm="onOkConfirm" />

    <!-- Power off confirmation (opened from the context menu) -->
    <BModal
      v-model="isPowerOffModalOpen"
      :title="$t('pageFactoryReset.contextMenu.powerOffModalTitle')"
      ok-variant="danger"
      :ok-title="$t('pageFactoryReset.contextMenu.powerOff')"
      :cancel-title="$t('global.action.cancel')"
      @ok="onPowerOffConfirm"
    >
      <p>{{ $t('pageFactoryReset.contextMenu.powerOffModalMessage') }}</p>
    </BModal>
  </BContainer>
</template>

<script setup>
import { ref, computed } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Alert from '@/components/Global/Alert.vue';
import PageTitle from '@/components/Global/PageTitle.vue';
import ModalReset from './FactoryResetModal.vue';
import { useContextMenu } from '@/components/ContextMenu';
import useLoadingBar from '@/components/Composables/useLoadingBarComposable';
import useToastComposable from '@/components/Composables/useToastComposable';
import stores from '@/store';
import eventBus from '@/eventBus';
import { useFactoryReset } from '@/api/composables/useFactoryReset';
import { useSystemInfo } from '@/api/composables/useSystemInfo';
import { useDelayedPowerOff } from '@/api/composables/useDelayedPowerOff';

const { t } = useI18n();
const toast = useToastComposable();
const { hideLoader, startLoader, endLoader } = useLoadingBar();

const { resetBios, resetToDefaults, isResetting } = useFactoryReset();

const authentication = stores.AuthenticationStore();
const { serverStatus, refetch: refetchSystemInfo } = useSystemInfo();

const resetOption = ref('resetBios');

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
      toast.successToast(t('pageFactoryReset.contextMenu.powerOffSuccess'));
      refetchSystemInfo();
    },
    onTimeout: () =>
      toast.warningToast(t('pageFactoryReset.contextMenu.powerOffTimeout')),
  })
    .then(() =>
      toast.infoToast(t('pageFactoryReset.contextMenu.powerOffRequested')),
    )
    .catch(() =>
      toast.errorToast(t('pageFactoryReset.contextMenu.powerOffError')),
    );
}

useContextMenu({
  items: computed(() => [
    {
      key: 'powerOffServer',
      label: t('pageFactoryReset.contextMenu.powerOff'),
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

const onResetSubmit = () => {
  eventBus.emit('modal-reset');
};
const onOkConfirm = () => {
  if (resetOption.value === 'resetBios') {
    onResetBiosConfirm();
  } else {
    onResetToDefaultsConfirm();
  }
};
const onResetBiosConfirm = () => {
  resetBios()
    .then((message) => {
      toast.successToast(message);
    })
    .catch(({ message }) => {
      toast.errorToast(message);
    });
};
const onResetToDefaultsConfirm = () => {
  startLoader();
  resetBios()
    .then(() => {
      return resetToDefaults();
    })
    .then((message) => {
      toast.successToast(message);
      setTimeout(() => {
        authentication.logout();
      }, 3000);
    })
    .catch(({ message }) => toast.errorToast(message))
    .finally(() => endLoader());
};
</script>

<style scoped>
label {
  color: #666;
  margin-left: 1.5rem;
  margin-bottom: 1rem;
}
</style>
