<template>
  <b-container fluid="xl">
    <page-title :title="$t('appPageTitle.inventory')" />

    <!-- Service indicators -->
    <service-indicator />

    <!-- Chassis table -->
    <table-chassis />
    <b-row>
      <b-col>
        <b-card no-body>
          <b-tabs content-class="mt-3" fill>
            <b-tab
              v-for="(val, index) in chassis"
              :key="index"
              :title="
                index === 0
                  ? $t('pageInventory.systemChassis')
                  : $t('pageInventory.ioExpansionChassis') + `${index}`
              "
              @click="currentTabUpdate(index)"
            >
              <b-container fluid="xl">
                <!-- Quicklinks section -->
                <page-section
                  v-if="currentTab === 0"
                  :section-title="$t('pageInventory.quicklinkTitle')"
                >
                  <b-row class="w-75">
                    <b-col
                      v-for="column in quicklinkColumns"
                      :key="column.id"
                      xl="4"
                    >
                      <div
                        v-for="item in column"
                        :key="item.id"
                        class="no-underline-link"
                      >
                        <BLink
                          :href="item.href"
                          :data-ref="item.dataRef"
                          @click.prevent="
                            scrollToOffsetInventory($refs, $event, index)
                          "
                        >
                          <icon-jump-link /> {{ item.linkText }}
                        </BLink>
                      </div>
                    </b-col>
                  </b-row>
                </page-section>
                <page-section
                  v-else
                  :section-title="$t('pageInventory.quicklinkTitle')"
                >
                  <b-row class="w-75">
                    <b-col
                      v-for="column in quicklinkMexColumns"
                      :key="column.id"
                      xl="4"
                    >
                      <div
                        v-for="item in column"
                        :key="item.id"
                        class="no-underline-link"
                      >
                        <BLink
                          :href="item.href"
                          :data-ref="item.dataRef"
                          @click.prevent="
                            scrollToOffsetInventory($refs, $event, index)
                          "
                        >
                          <icon-jump-link /> {{ item.linkText }}
                        </BLink>
                      </div>
                    </b-col>
                  </b-row>
                </page-section>
                <!-- System table -->
                <table-system v-if="currentTab === 0" ref="system" />

                <!-- BMC manager table -->
                <table-bmc-manager v-if="currentTab === 0" ref="bmc" />

                <!-- DIMM slot table -->
                <table-dimm-slot v-if="currentTab === 0" ref="dimms" />

                <!-- Fans table -->
                <table-fans
                  v-if="currentTab === 0"
                  ref="fans"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Power supplies table -->
                <table-power-supplies
                  v-if="currentTab === 0"
                  ref="powerSupply"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Processors table -->
                <table-processors v-if="currentTab === 0" ref="processors" />

                <!-- Assembly table -->
                <table-assembly
                  v-if="currentTab === 0"
                  ref="assembly"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- PCIe slots table -->
                <table-pcie-slots
                  v-if="currentTab === 0"
                  ref="pcieSlots"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Fabric Adapters -->
                <table-fabric-adapters
                  v-if="currentTab === 0"
                  ref="fabricAdapters"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Mex Chassis -->
                <alert
                  v-if="currentTab > 0 && isPoweredOff"
                  variant="info"
                  class="mb-4"
                >
                  <span>
                    {{ $t('pageInventory.alert.powerOffExpansionChassis') }}
                  </span>
                </alert>
                <!-- Fans table -->
                <table-fans
                  v-if="currentTab > 0"
                  ref="fans"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Power supplies table -->
                <table-power-supplies
                  v-if="currentTab > 0"
                  ref="powerSupply"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Assembly table -->
                <table-assembly
                  v-if="currentTab > 0"
                  ref="assembly"
                  :chassis="chassis[currentTab]?.uri"
                />
                <!-- PCIe slots table -->
                <table-pcie-slots
                  v-if="currentTab > 0"
                  ref="pcieSlots"
                  :chassis="chassis[currentTab]?.uri"
                />

                <!-- Fabric Adapters -->
                <table-fabric-adapters
                  v-if="currentTab > 0"
                  ref="fabricAdapters"
                  :chassis="chassis[currentTab]?.uri"
                />
              </b-container>
            </b-tab>
          </b-tabs>
        </b-card>
      </b-col>
    </b-row>
  </b-container>
</template>

<script setup>
import Alert from '@/components/Global/Alert.vue';
import PageTitle from '@/components/Global/PageTitle.vue';
import TableSystem from './InventoryTableSystem.vue';
import TablePowerSupplies from './InventoryTablePowerSupplies.vue';
import TableDimmSlot from './InventoryTableDimmSlot.vue';
import TableFans from './InventoryTableFans.vue';
import TableBmcManager from './InventoryTableBmcManager.vue';
import TableChassis from './InventoryTableChassis.vue';
import TableProcessors from './InventoryTableProcessors.vue';
import TableAssembly from './InventoryTableAssembly.vue';
import TableFabricAdapters from './InventoryFabricAdapters.vue';
import TablePcieSlots from './InventoryTablePcieSlots.vue';
import PageSection from '@/components/Global/PageSection.vue';
import ServiceIndicator from './InventoryServiceIndicator.vue';
import { default as IconJumpLink } from '@carbon/icons-vue/es/jump-link/16';
import { chunk } from 'lodash';
import { computed, ref, reactive } from 'vue';
import { usePageLoadingBar } from '@/components/Composables/usePageLoadingBar';
import { useI18n } from 'vue-i18n';
import useJumpLinkComposable from '../../../components/Composables/useJumpLinkComposable';
import { BLink } from 'bootstrap-vue-next';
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

const { t } = useI18n();
const { scrollToOffsetInventory } = useJumpLinkComposable();

const currentTab = ref(0);

const {
  chassis,
  isFetching: isInventoryFetching,
  isError: isInventoryError,
} = useInventory();
const { isFetching: isChassisFetching, isError: isChassisError } =
  useChassisInventory();
const { isFetching: isSystemFetching, isError: isSystemError } = useSystem();
const { isFetching: isBmcFetching, isError: isBmcError } = useBmc();
const { isFetching: isDimmsFetching, isError: isDimmsError } = useDimms();
const { isFetching: isProcessorsFetching, isError: isProcessorsError } =
  useProcessors();

const selectedChassisUri = computed(() => chassis.value[currentTab.value]?.uri);

const { isFetching: isFansFetching, isError: isFansError } =
  useFans(selectedChassisUri);
const { isFetching: isPowerSuppliesFetching, isError: isPowerSuppliesError } =
  usePowerSupplies(selectedChassisUri);
const { isFetching: isAssemblyFetching, isError: isAssemblyError } =
  useAssembly(selectedChassisUri);
const { isFetching: isPcieSlotsFetching, isError: isPcieSlotsError } =
  usePcieSlots(selectedChassisUri);
const { isFetching: isFabricAdaptersFetching, isError: isFabricAdaptersError } =
  useFabricAdapters(selectedChassisUri);

const { serverStatus } = useSystemInfo();

const isPageFetching = computed(
  () =>
    isInventoryFetching.value ||
    isChassisFetching.value ||
    isSystemFetching.value ||
    isBmcFetching.value ||
    isDimmsFetching.value ||
    isProcessorsFetching.value ||
    isFansFetching.value ||
    isPowerSuppliesFetching.value ||
    isAssemblyFetching.value ||
    isPcieSlotsFetching.value ||
    isFabricAdaptersFetching.value,
);

const isPageError = computed(
  () =>
    isInventoryError.value ||
    isChassisError.value ||
    isSystemError.value ||
    isBmcError.value ||
    isDimmsError.value ||
    isProcessorsError.value ||
    isFansError.value ||
    isPowerSuppliesError.value ||
    isAssemblyError.value ||
    isPcieSlotsError.value ||
    isFabricAdaptersError.value,
);

const isBusy = computed(() => isPageFetching.value);

usePageLoadingBar(isPageFetching, isPageError);

const links = reactive([
  {
    id: 'system',
    dataRef: 'system',
    href: '#system',
    linkText: t('pageInventory.system'),
  },
  {
    id: 'bmc',
    dataRef: 'bmc',
    href: '#bmc',
    linkText: t('pageInventory.bmcManager'),
  },
  {
    id: 'dimms',
    dataRef: 'dimms',
    href: '#dimms',
    linkText: t('pageInventory.dimmSlot'),
  },
  {
    id: 'fans',
    dataRef: 'fans',
    href: '#fans',
    linkText: t('pageInventory.fans'),
  },
  {
    id: 'powerSupply',
    dataRef: 'powerSupply',
    href: '#powerSupply',
    linkText: t('pageInventory.powerSupplies'),
  },
  {
    id: 'processors',
    dataRef: 'processors',
    href: '#processors',
    linkText: t('pageInventory.processors'),
  },
  {
    id: 'assembly',
    dataRef: 'assembly',
    href: '#assembly',
    linkText: t('pageInventory.assemblies'),
  },
  {
    id: 'pcieSlots',
    dataRef: 'pcieSlots',
    href: '#pcieSlots',
    linkText: t('pageInventory.pcieSlots'),
  },
  {
    id: 'fabricAdapters',
    dataRef: 'fabricAdapters',
    href: '#fabricAdapters',
    linkText: t('pageInventory.fabricAdapters'),
  },
]);
const mexLinks = reactive([
  {
    id: 'fans',
    dataRef: 'fans',
    href: '#fans',
    linkText: t('pageInventory.fans'),
  },
  {
    id: 'powerSupply',
    dataRef: 'powerSupply',
    href: '#powerSupply',
    linkText: t('pageInventory.powerSupplies'),
  },
  {
    id: 'assembly',
    dataRef: 'assembly',
    href: '#assembly',
    linkText: t('pageInventory.assemblies'),
  },
  {
    id: 'pcieSlots',
    dataRef: 'pcieSlots',
    href: '#pcieSlots',
    linkText: t('pageInventory.pcieSlots'),
  },
  {
    id: 'fabricAdapters',
    dataRef: 'fabricAdapters',
    href: '#fabricAdapters',
    linkText: t('pageInventory.fabricAdapters'),
  },
]);

const quicklinkColumns = computed(() => {
  return chunk(links, 3);
});
const quicklinkMexColumns = computed(() => {
  return chunk(mexLinks, 2);
});
const isPoweredOff = computed(() =>
  serverStatus.value === 'off' ? true : false,
);

function currentTabUpdate(index) {
  currentTab.value = index;
}
</script>

<style lang="scss" scoped>
.no-underline-link {
  :deep(a) {
    text-decoration: none;
    &:hover {
      text-decoration: underline;
    }
  }
}
</style>
