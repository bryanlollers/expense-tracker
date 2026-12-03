import { beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../app.vue'
import BudgetProgress from '../components/budgets/BudgetProgress.vue'
import BaseModal from '../components/ui/BaseModal.vue'
import Pagination from '../components/ui/Pagination.vue'
import Budgets from '../pages/budgets.vue'
import { useFeedback } from '../composables/useFeedback'
import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import { localDate } from '../utils/finance'

beforeEach(() => {
  vi.stubGlobal('useAuthStore', () => ({ profile: { currency: 'USD' } }))
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('onMounted', onMounted)
  vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
})

it('discards page-local workspace state when the account changes', async () => {
  const auth = reactive({ user: { id: 'first' } })
  vi.stubGlobal('useAuthStore', () => auth)
  vi.stubGlobal('useRoute', () => ({ meta: {} }))
  const page = defineComponent({
    setup() {
      const initialAccount = auth.user.id
      return () => h('p', initialAccount)
    },
  })
  const wrapper = mount(App, {
    global: {
      components: {
        NuxtLayout: defineComponent({
          setup:
            (_, { slots }) =>
            () =>
              h('main', slots.default?.()),
        }),
        NuxtPage: page,
      },
    },
  })
  expect(wrapper.get('main').text()).toBe('first')
  auth.user = { id: 'second' }
  await wrapper.vm.$nextTick()
  expect(wrapper.get('main').text()).toBe('second')
})

it('hides previous-month budget actions during a fetch and after a fetch failure', async () => {
  const initialMonth = localDate().slice(0, 7)
  const store = reactive({
    loadedMonth: initialMonth,
    items: [
      {
        id: 'budget',
        category_id: null,
        month: `${initialMonth}-01`,
        amount: 100,
      },
    ],
    fetch: vi.fn().mockResolvedValue(undefined),
  })
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('useFeedback', useFeedback)
  vi.stubGlobal('useBudgetsStore', () => store)
  vi.stubGlobal('useCategoriesStore', () => ({
    items: [],
    fetch: async () => {},
  }))
  vi.stubGlobal('useTransactionsStore', () => ({
    summary: async () => ({
      income: 0,
      expenses: 0,
      category_totals: [],
      monthly_totals: [],
    }),
  }))
  const wrapper = mount(Budgets, {
    global: {
      stubs: {
        UiPageHeader: { template: '<header><slot /></header>' },
        UiFeedback: { props: ['error'], template: '<p>{{ error }}</p>' },
        UiAppIcon: true,
        UiEmptyState: true,
        BudgetsBudgetProgress: true,
      },
    },
  })
  await flushPromises()
  expect(wrapper.find('[aria-label="Edit overall budget"]').exists()).toBe(true)
  const nextLoad = Promise.withResolvers<undefined>()
  store.fetch.mockReturnValueOnce(nextLoad.promise)
  await wrapper.get('#budget-month').setValue('2099-01')
  expect(wrapper.find('[aria-label="Edit overall budget"]').exists()).toBe(
    false,
  )
  expect(wrapper.find('[aria-label="Delete overall budget"]').exists()).toBe(
    false,
  )
  nextLoad.reject(new Error('Could not load budgets'))
  await flushPromises()
  expect(wrapper.text()).toContain('Could not load budgets')
  expect(wrapper.find('[aria-label="Edit overall budget"]').exists()).toBe(
    false,
  )
})

it('blocks dialog dismissal until a pending action settles', async () => {
  const wrapper = mount(BaseModal, {
    props: { title: 'Add transaction', pending: true },
    global: { stubs: { teleport: true, UiAppIcon: true } },
  })
  const close = () =>
    wrapper.get<HTMLButtonElement>('button[aria-label="Close dialog"]')
  const cancel = () =>
    wrapper
      .get('dialog')
      .element.dispatchEvent(new Event('cancel', { cancelable: true }))
  expect(close().attributes('disabled')).toBeDefined()
  expect(cancel()).toBe(false)
  expect(wrapper.emitted('close')).toBeUndefined()
  await wrapper.setProps({ pending: false })
  expect(close().element.disabled).toBe(false)
  close().element.click()
  expect(wrapper.emitted('close')).toHaveLength(1)
  expect(cancel()).toBe(false)
  expect(wrapper.emitted('close')).toHaveLength(2)
  wrapper.unmount()
})
describe('budget progress', () => {
  it('exposes the actual over-budget percentage to assistive technology', () => {
    const wrapper = mount(BudgetProgress, {
      props: { name: 'Dining', amount: 100, spent: 125 },
      global: { stubs: { UiAppIcon: true } },
    })
    expect(
      wrapper.get('[role="progressbar"]').attributes('aria-valuenow'),
    ).toBe('100')
    expect(
      wrapper.get('[role="progressbar"]').attributes('aria-valuetext'),
    ).toBe('125% used')
    expect(wrapper.text()).toContain('$25.00 over')
  })
})
describe('pagination', () => {
  it('disables previous on first page and emits the next page', async () => {
    const wrapper = mount(Pagination, {
      props: { page: 1, count: 25, pageSize: 10 },
      global: { stubs: { UiAppIcon: true } },
    })
    expect(
      wrapper.get('[aria-label="Previous page"]').attributes('disabled'),
    ).toBeDefined()
    await wrapper.get('[aria-label="Next page"]').trigger('click')
    expect(wrapper.emitted('change')).toEqual([[2]])
  })
  it('disables next on the final partial page', () => {
    const wrapper = mount(Pagination, {
      props: { page: 3, count: 25, pageSize: 10 },
      global: { stubs: { UiAppIcon: true } },
    })
    expect(wrapper.text()).toContain('21–25')
    expect(
      wrapper.get('[aria-label="Next page"]').attributes('disabled'),
    ).toBeDefined()
  })
})
