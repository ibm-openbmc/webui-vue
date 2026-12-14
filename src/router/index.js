import { createRouter, createWebHashHistory } from 'vue-router';
import routes from './routes';
import stores from '@/store';
import api from '@/store/api';
import { queryClient } from '@/main';
import { isPassiveBmcManager } from '@/api/composables/useSystemInfo';

const BMC_MANAGER_PATH = '/redfish/v1/Managers/bmc';

// Resolves the BMC role using the same query key as useRedfishResource, so a
// cached Manager response is reused instead of issuing another request.
async function isPassiveBmc() {
  const manager = await queryClient.fetchQuery({
    queryKey: ['redfish', 'resource', BMC_MANAGER_PATH],
    queryFn: async () => (await api.get(BMC_MANAGER_PATH)).data,
    staleTime: 30 * 1000,
  });
  return isPassiveBmcManager(manager);
}

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  linkExactActiveClass: 'nav-link--current',
});

router.beforeEach(async (to, from, next) => {
  const authenticationStore = stores.AuthenticationStore();
  if (to.matched.some((record) => record.meta.requiresAuth)) {
    if (!authenticationStore.isLoggedIn) {
      next('/login');
      return;
    }
    // Routes not available on a passive BMC render the same page as an
    // unknown route, keeping the requested URL in the address bar.
    if (to.matched.some((record) => record.meta.hideOnPassiveBmc)) {
      try {
        if (await isPassiveBmc()) {
          next({
            name: 'page-not-found',
            params: { pathMatch: to.path.substring(1).split('/') },
            query: to.query,
            hash: to.hash,
            replace: true,
          });
          return;
        }
      } catch (error) {
        // Role could not be determined; do not block navigation
        console.error('Unable to determine BMC role:', error);
      }
    }
    next();
  } else {
    next();
  }
});

export default router;
