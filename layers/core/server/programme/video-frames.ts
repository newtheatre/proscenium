// VL5 (C-64): the frame list a production's page sends, apart from video.ts so the performance
// writes that check addresses do not import the production service.
import { all } from '#kit'
import { productionBySlug } from './service'
import { playerHosts } from './video'
import { frameOrigins, framePolicy, parseVideo } from '../../shared/video'

/** VL5: the content-security header a production's page needs, naming only switched-on hosts its public dates use. */
export async function productionFramePolicy(slug: string): Promise<string | null> {
  const found = await productionBySlug(slug)
  if (!found) return null
  const hosts = await playerHosts()
  const rows = await all<{ video_url: string }>(
    `SELECT f.video_url FROM core_performances f JOIN core_productions p ON p.id = f.production_id
      WHERE f.production_id = ? AND p.state IN ('published', 'cancelled') AND f.video_url IS NOT NULL AND f.state IN ('scheduled', 'completed')`,
    found.id,
  )
  return framePolicy(frameOrigins([...new Set(rows.map(r => parseVideo(r.video_url, hosts)?.host).filter(h => h !== undefined))]))
}
