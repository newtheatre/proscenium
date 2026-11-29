// Tasks overdue: open tasks past their due date now, on productions playing in the period.
import { defineMeasure } from '#kit'
import { countOverdueTasks } from '../../measures'

export default defineMeasure({ label: 'productions.measures.tasks-overdue', unit: 'count', combine: 'level', by: ['production'], ability: 'productions.task.view', read: countOverdueTasks })
