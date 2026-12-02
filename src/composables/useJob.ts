import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { api } from '@/api/client'
import type { JobSnapshot } from '@/api/types'

/**
 * Follow a background job via Server-Sent Events, falling back to polling
 * if the stream drops. Calls onDone once when the job reaches a final state.
 */
export function useJob(onDone?: (job: JobSnapshot) => void) {
  const job = shallowRef<JobSnapshot | null>(null)
  const following = ref(false)
  let es: EventSource | null = null
  let poll: number | undefined
  let doneFired = false

  const finished = (j: JobSnapshot) => ['done', 'failed', 'cancelled'].includes(j.status)

  function update(j: JobSnapshot) {
    job.value = j
    if (finished(j) && !doneFired) {
      doneFired = true
      stop()
      onDone?.(j)
    }
  }

  function stop() {
    es?.close()
    es = null
    if (poll) window.clearInterval(poll)
    poll = undefined
    following.value = false
  }

  function startPolling(id: string) {
    if (poll) return
    poll = window.setInterval(async () => {
      try {
        update(await api.jobs.get(id))
      } catch {
        /* keep trying */
      }
    }, 1000)
  }

  function follow(initial: JobSnapshot | string) {
    stop()
    doneFired = false
    const id = typeof initial === 'string' ? initial : initial.id
    if (typeof initial !== 'string') update(initial)
    if (job.value && finished(job.value)) return
    following.value = true
    es = new EventSource(api.jobs.eventsUrl(id))
    const handler = (e: MessageEvent) => update(JSON.parse(e.data))
    es.addEventListener('progress', handler)
    es.addEventListener('end', handler)
    es.onerror = () => {
      es?.close()
      es = null
      if (!job.value || !finished(job.value)) startPolling(id)
    }
  }

  async function cancel() {
    if (job.value) job.value = await api.jobs.cancel(job.value.id)
  }

  onBeforeUnmount(stop)
  return { job, following, follow, stop, cancel }
}
