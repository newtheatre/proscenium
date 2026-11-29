// L1: festival control for one festival, or 'current' for the one running today or next (FE-22).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { controlOf } from '../../../control'

export default defineRoute({ ability: 'festival.control.view', rateLimit: 'default' }, async event => controlOf(getRouterParam(event, 'id') ?? 'current'))
