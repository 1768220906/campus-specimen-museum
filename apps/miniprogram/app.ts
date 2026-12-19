import { authStore } from './store/auth';

App({
  onLaunch() {
    authStore.restore();
  },
});
