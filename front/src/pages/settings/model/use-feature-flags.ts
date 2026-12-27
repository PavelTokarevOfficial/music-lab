import { computed, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { queryErrorMessage } from '@/shared/api'
import {
    createFeatureFlag,
    deleteFeatureFlag,
    featureFlagKeys,
    fetchFeatureFlags,
    updateFeatureFlag,
    type FeatureFlag,
} from '../api/feature-flags'

function emptyFlag(): FeatureFlag {
    return { key: '', name: '', description: '', type: 'string', value: '' }
}

function validate(draft: FeatureFlag): string | null {
    const key = draft.key.trim()
    if (!key) return 'Укажите ключ поля'
    if (/\s/.test(key)) return 'Ключ поля не должен содержать пробелы'
    if (!draft.name.trim()) return 'Укажите название поля'
    if (
        draft.type === 'number' &&
        (draft.value.trim() === '' || !Number.isFinite(Number(draft.value.trim())))
    ) {
        return 'Значение должно быть числом'
    }
    if (draft.type === 'boolean' && draft.value !== 'true' && draft.value !== 'false') {
        return 'Значение чекбокса должно быть true или false'
    }
    return null
}

export function useFeatureFlags() {
    const queryClient = useQueryClient()
    const drafts = reactive<Record<string, FeatureFlag>>({})
    const error = ref('')
    const notice = ref('')
    const savingKey = ref<string | null>(null)
    const adding = ref(false)
    const savingNew = ref(false)
    const newFlag = reactive<FeatureFlag>(emptyFlag())

    const query = useQuery({
        queryKey: featureFlagKeys.all(),
        queryFn: fetchFeatureFlags,
    })
    const flags = computed<FeatureFlag[]>(() => query.data.value ?? [])
    const loading = computed(() => query.isPending.value)
    const loadError = ref('')
    let draftsInitialized = false
    watch(
        () => query.error.value,
        (reason) => {
            loadError.value = reason
                ? queryErrorMessage(reason, 'Не удалось загрузить настройки')
                : ''
        },
        { immediate: true }
    )
    const displayError = computed(() => error.value || loadError.value)

    const updateMutation = useMutation({
        mutationFn: (input: {
            originalKey: string
            data: Parameters<typeof updateFeatureFlag>[1]
        }) => updateFeatureFlag(input.originalKey, input.data),
        onSuccess: (updated, variables) => {
            queryClient.setQueryData<FeatureFlag[]>(featureFlagKeys.all(), (current) => {
                const list = current ?? []
                const existing = list.some((flag) => flag.key === variables.originalKey)
                if (!existing) return [...list, updated]
                return list.map((flag) => (flag.key === variables.originalKey ? updated : flag))
            })
        },
    })
    const createMutation = useMutation({
        mutationFn: createFeatureFlag,
        onSuccess: (created) => {
            queryClient.setQueryData<FeatureFlag[]>(featureFlagKeys.all(), (current) => [
                ...(current ?? []),
                created,
            ])
        },
    })
    const deleteMutation = useMutation({
        mutationFn: deleteFeatureFlag,
        onSuccess: (_result, key) => {
            queryClient.setQueryData<FeatureFlag[]>(featureFlagKeys.all(), (current) =>
                (current ?? []).filter((flag) => flag.key !== key)
            )
        },
    })

    function setDrafts(list: FeatureFlag[]) {
        for (const key of Object.keys(drafts)) delete drafts[key]
        for (const flag of list) drafts[flag.key] = { ...flag }
    }

    watch(
        () => query.data.value,
        (list) => {
            if (!list || draftsInitialized) return
            setDrafts(list)
            draftsInitialized = true
        },
        { immediate: true }
    )

    function clearMessages() {
        error.value = ''
        loadError.value = ''
        notice.value = ''
    }

    async function saveFlag(originalKey: string) {
        const draft = drafts[originalKey]
        if (!draft) return
        const problem = validate(draft)
        if (problem) {
            error.value = problem
            notice.value = ''
            return
        }

        savingKey.value = originalKey
        clearMessages()
        try {
            const updated = await updateMutation.mutateAsync({
                originalKey,
                data: {
                    key: draft.key.trim(),
                    name: draft.name.trim(),
                    description: draft.description.trim(),
                    type: draft.type,
                    value: draft.value,
                },
            })
            if (originalKey !== updated.key) delete drafts[originalKey]
            drafts[updated.key] = { ...updated }
            notice.value = 'Изменения сохранены'
        } catch (reason) {
            error.value = queryErrorMessage(reason, 'Не удалось сохранить поле')
        } finally {
            savingKey.value = null
        }
    }

    async function removeFlag(key: string) {
        const label = drafts[key]?.name.trim() || key
        if (!window.confirm(`Удалить поле «${label}»?`)) return

        savingKey.value = key
        clearMessages()
        try {
            await deleteMutation.mutateAsync(key)
            delete drafts[key]
            notice.value = 'Поле удалено'
        } catch (reason) {
            error.value = queryErrorMessage(reason, 'Не удалось удалить поле')
        } finally {
            savingKey.value = null
        }
    }

    function openAdd() {
        clearMessages()
        Object.assign(newFlag, emptyFlag())
        adding.value = true
    }

    function cancelAdd() {
        adding.value = false
        Object.assign(newFlag, emptyFlag())
        clearMessages()
    }

    async function saveNew() {
        const problem = validate(newFlag)
        if (problem) {
            error.value = problem
            notice.value = ''
            return
        }

        savingNew.value = true
        clearMessages()
        try {
            const created = await createMutation.mutateAsync({
                key: newFlag.key.trim(),
                name: newFlag.name.trim(),
                description: newFlag.description.trim(),
                type: newFlag.type,
                value: newFlag.value,
            })
            drafts[created.key] = { ...created }
            adding.value = false
            Object.assign(newFlag, emptyFlag())
            notice.value = 'Поле добавлено'
        } catch (reason) {
            error.value = queryErrorMessage(reason, 'Не удалось добавить поле')
        } finally {
            savingNew.value = false
        }
    }

    return {
        flags,
        drafts,
        loading,
        error: displayError,
        notice,
        savingKey,
        adding,
        savingNew,
        newFlag,
        saveFlag,
        removeFlag,
        openAdd,
        cancelAdd,
        saveNew,
    }
}
