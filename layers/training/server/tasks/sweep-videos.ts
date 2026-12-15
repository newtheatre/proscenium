// Daily at 03:45 (VD7): videos Stream holds that no version needs any more are deleted, a share a run.
import { defineTask } from '#kit'
import { sweepVideos } from '../video-sweep'

export default defineTask(async (unit, { dueAt }) => { await sweepVideos(unit, dueAt) })
