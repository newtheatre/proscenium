// A lesson's sections as its author edits them, and whether its version can still change (K10, TR-39).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { lessonForEditing } from '../../../../../../lessons'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, (event, { record }) => lessonForEditing(record!.id, getRouterParam(event, 'step', { decode: true })!))
