// K10's uploaded videos (VD1, VD2): the state of each video the drafts name, read from the server
// every five seconds while any of them is still uploading or processing, and the upload itself, sent
// from the browser straight to Stream's one-time address.
import type { LessonVideos, VideoView } from '../../server/videos'

const FOLLOW_MS = 5000 // not-policy: VD2 reads an unsettled video every five seconds
const UNSETTLED = new Set(['uploading', 'processing'])

const fresh = (status: VideoView['status']): VideoView => ({ status, reason: null, durationSeconds: null, signedToken: null })

export function useLessonVideos(courseId: MaybeRefOrGetter<string>, named: () => (string | null)[], loaded: () => LessonVideos | undefined) {
  const act = useTrainingAct()
  const videos = ref<LessonVideos>({})
  watch(loaded, (v) => { if (v) videos.value = { ...videos.value, ...v } }, { immediate: true })
  const base = computed(() => `/api/training/courses/${encodeURIComponent(toValue(courseId))}/videos`)

  // Uploaded here, so followed before a draft names them.
  const uploaded = ref<string[]>([])
  const waiting = computed(() => [...new Set([...named(), ...uploaded.value].filter((id): id is string => !!id))].filter(id => UNSETTLED.has(videos.value[id]?.status ?? '')))

  async function check(id: string) {
    try {
      const state = await act<VideoView>(`${base.value}/${encodeURIComponent(id)}/check`, { method: 'POST', body: {} })
      videos.value = { ...videos.value, [id]: state }
    }
    catch { /* Stream unreachable for now: the next tick asks again */ }
  }

  let timer: ReturnType<typeof setInterval> | undefined
  watch(() => waiting.value.length > 0, (any) => {
    clearInterval(timer)
    timer = undefined
    if (any && import.meta.client) timer = setInterval(() => waiting.value.forEach(check), FOLLOW_MS)
  }, { immediate: true })
  onMounted(() => waiting.value.forEach(check))
  onBeforeUnmount(() => clearInterval(timer))

  /** Uploads a file to Stream through a one-time address; answers the new video's id. */
  async function upload(file: File, progress: (share: number) => void = () => {}): Promise<string> {
    const { videoId, uploadUrl } = await act<{ videoId: string, uploadUrl: string }>(base.value, { method: 'POST', body: {} })
    videos.value = { ...videos.value, [videoId]: fresh('uploading') }
    uploaded.value = [...uploaded.value, videoId]
    const sent = await sendFile(uploadUrl, file, progress)
    videos.value = { ...videos.value, [videoId]: sent ? fresh('processing') : { ...fresh('failed'), reason: 'upload' } }
    if (!sent) throw new Error('upload')
    return videoId
  }

  const { t } = useT()
  const { confirm } = useConfirm()
  const toast = useToast()
  const { toRefusal, phrase } = useRefusal()

  /** VD8: deletes a video from Stream at once, after a confirmation naming the published versions that use it. */
  async function removeNow(id: string, section: string): Promise<void> {
    try {
      const use = await act<{ versions: { number: number }[] }>(`${base.value}/${encodeURIComponent(id)}`, { method: 'GET' })
      const numbers = use.versions.map(v => v.number).join(', ')
      const asked = await confirm({
        verb: t('training.video-delete.verb'),
        thing: t('training.video-delete.thing', { section }),
        consequence: numbers ? t('training.video-delete.used', { versions: numbers }) : t('training.video-delete.unused'),
        button: t('training.video-delete.button'),
      })
      if (!asked) return
      await act(`${base.value}/${encodeURIComponent(id)}/delete`, { method: 'POST', body: { confirm: true } })
      videos.value = { ...videos.value, [id]: fresh('deleted') }
      toast.add({ title: t('training.video-delete.done'), color: 'success' })
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: phrase(refusal.reason) ?? t('training.video-delete.failed'), description: phrase(refusal.remedy), color: 'error' })
    }
  }

  return { videos, upload, removeNow }
}
