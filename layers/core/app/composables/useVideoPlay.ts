// Click-to-play for a video (C-64, VL4): nothing is asked of the host until Play is pressed, and
// "Remember" keeps the choice in this browser only, never as consent the theatre stores.
import type { VideoHost } from '../../shared/video'

const key = (host: VideoHost) => `core.video.play.${host}`

export function useVideoPlay(host: () => VideoHost) {
  const playing = ref(false)
  const remember = ref(false)
  onMounted(() => {
    try {
      playing.value = localStorage.getItem(key(host())) === '1'
    }
    catch {
      playing.value = false
    }
  })
  function play() {
    playing.value = true
    if (!remember.value) return
    try {
      localStorage.setItem(key(host()), '1')
    }
    catch {
      // Private browsing and blocked storage: the notice shows again next time.
    }
  }
  return { playing, remember, play }
}
