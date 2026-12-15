// The door's figures for Festival's control and attendance (BO-74), from the door counter (BO-73).
import { headcountFor } from '../../headcount'

export default {
  async counts(performanceIds: readonly string[]) {
    return headcountFor([...performanceIds])
  },
}
