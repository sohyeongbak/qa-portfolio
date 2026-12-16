import { createRouter, createWebHashHistory } from 'vue-router'
import { authReady, user } from './auth'

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/sprint' },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    { path: '/sprint', name: 'sprint', component: () => import('./views/SprintView.vue') },
    { path: '/testcases', name: 'testcases', component: () => import('./views/TestCasesView.vue') },
    { path: '/testcases/:id', name: 'testcase', component: () => import('./views/TestCasesView.vue') },
    { path: '/defects', name: 'defects', component: () => import('./views/DefectsView.vue') },
    { path: '/defects/:key', name: 'defect', component: () => import('./views/DefectsView.vue') },
    { path: '/spec', name: 'spec', component: () => import('./views/SpecView.vue') },
    { path: '/risk', name: 'risk', component: () => import('./views/RiskView.vue') },
    { path: '/runs', name: 'runs', component: () => import('./views/RunsView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/sprint' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  await authReady
  if (!user.value && to.name !== 'login') return { name: 'login' }
  if (user.value && to.name === 'login') return { name: 'sprint' }
  return true
})
