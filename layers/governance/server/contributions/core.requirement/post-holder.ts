// governance.post-holder:<post id> (GV-17): "Holds the post Treasurer", for a duty, a competency or a post.
import { officeRequirement } from '../../office-requirement'

export default officeRequirement({
  prefix: 'governance.post-holder:',
  table: 'governance_posts',
  label: name => `Holds the post ${name}`,
  gone: 'A post no longer kept',
  signIn: 'Sign in if you hold it.',
  office: post => ({ post }),
})
