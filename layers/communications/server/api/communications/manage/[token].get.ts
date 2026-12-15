// S15: the one list a manage link names and where the person stands. Changes nothing (T2).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { manageView } from '../../../links'

export default defineRoute({ public: true, rateLimit: 'public-form', tokens: ['token'] }, async event => manageView(getRouterParam(event, 'token') ?? ''))
