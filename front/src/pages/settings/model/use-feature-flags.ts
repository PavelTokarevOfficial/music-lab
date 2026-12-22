import { onMounted, reactive, ref } from 'vue'
import {
    createFeatureFlag,
    deleteFeatureFlag,
    fetchFeatureFlags,
    updateFeatureFlag,
    type FeatureFlag,
} from '../api/feature-flags'

function emptyFlag(): FeatureFlag {
    return { key: '', name: '', description: '', type: 'string', value: '' }
}

function messageFrom(reason: unknown, fallback: string): string {
    return reason instanceof Error ? reason.message : fallback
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
    const flags = ref<FeatureFlag[]>([])
    const drafts = reactive<Record<string, FeatureFlag>>({})
    const loading = ref(true)
    const error = ref('')
    const notice = ref('')
    const savingKey = ref<string | null>(null)
    const adding = ref(false)
    const savingNew = ref(false)
    const newFlag = reactive<FeatureFlag>(emptyFlag())

    function setDrafts(list: FeatureFlag[]) {
        for (const key of Object.keys(drafts)) delete drafts[key]
        for (const flag of list) drafts[flag.key] = { ...flag }
    }

    function clearMessages() {
        error.value = ''
        notice.value = ''
    }

    async function load() {
        loading.value = true
        clearMessages()
        try {
            const result = await fetchFeatureFlags()
            flags.value = result
            setDrafts(result)
        } catch (reason) {
            error.value = messageFrom(reason, 'Не удалось загрузить настройки')
        } finally {
            loading.value = false
        }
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
            const updated = await updateFeatureFlag(originalKey, {
                key: draft.key.trim(),
                name: draft.name.trim(),
                description: draft.description.trim(),
                type: draft.type,
                value: draft.value,
            })
            flags.value = flags.value.map((flag) => (flag.key === originalKey ? updated : flag))
            if (originalKey !== updated.key) delete drafts[originalKey]
            drafts[updated.key] = { ...updated }
            notice.value = 'Изменения сохранены'
        } catch (reason) {
            error.value = messageFrom(reason, 'Не удалось сохранить поле')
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
            await deleteFeatureFlag(key)
            flags.value = flags.value.filter((flag) => flag.key !== key)
            delete drafts[key]
            notice.value = 'Поле удалено'
        } catch (reason) {
            error.value = messageFrom(reason, 'Не удалось удалить поле')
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
            const created = await createFeatureFlag({
                key: newFlag.key.trim(),
                name: newFlag.name.trim(),
                description: newFlag.description.trim(),
                type: newFlag.type,
                value: newFlag.value,
            })
            flags.value = [...flags.value, created]
            drafts[created.key] = { ...created }
            adding.value = false
            Object.assign(newFlag, emptyFlag())
            notice.value = 'Поле добавлено'
        } catch (reason) {
            error.value = messageFrom(reason, 'Не удалось добавить поле')
        } finally {
            savingNew.value = false
        }
    }

    onMounted(() => {
        void load()
    })

    return {
        flags,
        drafts,
        loading,
        error,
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
