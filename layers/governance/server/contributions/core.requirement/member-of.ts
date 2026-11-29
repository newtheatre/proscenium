// governance.member-of:<body id> (GV-17): "Is on the Committee", for a duty, a competency or a post.
import { officeRequirement } from '../../office-requirement'

export default officeRequirement({
  prefix: 'governance.member-of:',
  table: 'governance_bodies',
  label: name => `Is on the ${name}`,
  gone: 'A body no longer kept',
  signIn: 'Sign in if you are on it.',
  office: body => ({ body }),
})
