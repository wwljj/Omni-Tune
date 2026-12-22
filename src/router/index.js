import { createRouter, createWebHistory } from 'vue-router'
import { isMobileDevice } from '../config/api'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/Home.vue'),
  },
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('../views/Settings.vue'),
  },
  {
    path: '/karaoke',
    name: 'Karaoke',
    component: () => import('../views/Karaoke.vue'),
    beforeEnter: () => {
      if (typeof window !== 'undefined' && isMobileDevice()) {
        return {
          name: 'Home',
          query: {
            karaokeBlocked: 'mobile',
          },
        }
      }

      return true
    },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

export default router;
