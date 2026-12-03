import type { Budget } from '~/types/database'
import { budgetSchema } from '~/utils/finance'
import { getDemoRepository } from '~/utils/demoRepository'
export const useBudgetsStore = defineStore('budgets', () => {
  const items = ref<Budget[]>([])
  const loadedMonth = ref('')
  let request = 0
  let requestedMonth = ''
  async function fetch(month: string) {
    const current = ++request
    const monthKey = month.slice(0, 7)
    requestedMonth = monthKey
    if (useDemoMode()) {
      items.value = getDemoRepository().budgets(month)
      loadedMonth.value = monthKey
      return
    }
    const { data, error } = await useDatabase()
      .from('budgets')
      .select('*')
      .eq('month', `${monthKey}-01`)
      .order('created_at')
    if (current !== request) return
    if (error) throw new Error(error.message)
    items.value = data
    loadedMonth.value = monthKey
  }
  async function save(input: unknown, id?: string) {
    const values = budgetSchema.parse(input)
    if (useDemoMode()) {
      getDemoRepository().saveBudget(values, id)
      await fetch(values.month)
      return
    }
    const user = useAuthStore().user
    if (!user) throw new Error('Please sign in')
    const client = useDatabase()
    const query = id
      ? client.from('budgets').update(values).eq('id', id)
      : client.from('budgets').insert({ ...values, user_id: user.id })
    const { error } = await query
    if (error)
      throw new Error(
        error.code === '23505'
          ? 'A budget already exists for this month and category. Edit the existing budget.'
          : error.message,
      )
    if (
      useAuthStore().user?.id === user.id &&
      requestedMonth === values.month.slice(0, 7)
    )
      await fetch(values.month)
  }
  async function remove(id: string) {
    if (useDemoMode()) {
      getDemoRepository().removeBudget(id)
      items.value = items.value.filter((b) => b.id !== id)
      return
    }
    const { error } = await useDatabase().from('budgets').delete().eq('id', id)
    if (error) throw new Error(error.message)
    items.value = items.value.filter((v) => v.id !== id)
  }
  function $reset() {
    ++request
    requestedMonth = ''
    items.value = []
    loadedMonth.value = ''
  }
  async function range(start: string, end: string) {
    if (useDemoMode()) return getDemoRepository().budgets(start, end)
    const { data, error } = await useDatabase()
      .from('budgets')
      .select('*')
      .gte('month', `${start.slice(0, 7)}-01`)
      .lte('month', `${end.slice(0, 7)}-01`)
      .order('month', { ascending: false })
    if (error) throw new Error(error.message)
    return data
  }
  return { items, loadedMonth, fetch, save, remove, range, $reset }
})
