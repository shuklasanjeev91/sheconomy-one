import { createKeyedStatusStore } from '~/lib/create-keyed-status-store'
import {
  fetchEventRegistrationState,
  fetchPostEventRsvpState,
} from '~/community/lib/events'

export type EventRsvpStatus = {
  isGoing: boolean
}

const EMPTY: EventRsvpStatus = { isGoing: false }

/** Post-event RSVPs keyed by post id (`post:{id}`). */
const postStore = createKeyedStatusStore<EventRsvpStatus>(EMPTY)
/** Community event registrations keyed by event id (`event:{id}`). */
const eventStore = createKeyedStatusStore<EventRsvpStatus>(EMPTY)

function postKey(postId: string) {
  return `post:${postId}`
}

function eventKey(eventId: string) {
  return `event:${eventId}`
}

export function getPostEventRsvpSnapshot(postId?: string | null): EventRsvpStatus {
  if (!postId) return EMPTY
  return postStore.getSnapshot(postKey(postId))
}

export function hasPostEventRsvpState(postId?: string | null): boolean {
  if (!postId) return false
  return postStore.has(postKey(postId))
}

export function setPostEventRsvpState(postId: string, state: EventRsvpStatus) {
  postStore.set(postKey(postId), state)
}

export function subscribePostEventRsvpState(
  postId: string | null | undefined,
  listener: () => void,
) {
  if (!postId) return () => {}
  return postStore.subscribe(postKey(postId), listener)
}

export function resetEventRsvpStatusStores() {
  postStore.reset()
  eventStore.reset()
}

export async function ensurePostEventRsvpState(
  viewerId: string | null | undefined,
  postId: string | null | undefined,
  options?: { force?: boolean },
): Promise<EventRsvpStatus> {
  if (!postId) return EMPTY
  return postStore.ensure(
    viewerId,
    postKey(postId),
    async (userId, key) => {
      const id = key.slice('post:'.length)
      const state = await fetchPostEventRsvpState(id, userId)
      return { isGoing: state.isRsvped }
    },
    options,
  )
}

export function getEventRegistrationSnapshot(eventId?: string | null): EventRsvpStatus {
  if (!eventId) return EMPTY
  return eventStore.getSnapshot(eventKey(eventId))
}

export function hasEventRegistrationState(eventId?: string | null): boolean {
  if (!eventId) return false
  return eventStore.has(eventKey(eventId))
}

export function setEventRegistrationState(eventId: string, state: EventRsvpStatus) {
  eventStore.set(eventKey(eventId), state)
}

export function subscribeEventRegistrationState(
  eventId: string | null | undefined,
  listener: () => void,
) {
  if (!eventId) return () => {}
  return eventStore.subscribe(eventKey(eventId), listener)
}

export async function ensureEventRegistrationState(
  viewerId: string | null | undefined,
  eventId: string | null | undefined,
  options?: { force?: boolean },
): Promise<EventRsvpStatus> {
  if (!eventId) return EMPTY
  return eventStore.ensure(
    viewerId,
    eventKey(eventId),
    async (userId, key) => {
      const id = key.slice('event:'.length)
      const state = await fetchEventRegistrationState(id, userId)
      return { isGoing: state.isRegistered }
    },
    options,
  )
}

/** Keep post RSVP + linked community event registration aligned when both exist. */
export function syncLinkedEventRsvp(
  postId: string,
  communityEventId: string | null | undefined,
  isGoing: boolean,
) {
  setPostEventRsvpState(postId, { isGoing })
  if (communityEventId) {
    setEventRegistrationState(communityEventId, { isGoing })
  }
}
