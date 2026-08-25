import { query, close } from '@scienceviddb/db'

async function main() {
  const videos = await query(
    'SELECT COUNT(*)::int AS n, MIN(published_at) AS oldest, MAX(published_at) AS newest FROM videos'
  )
  const recent = await query(
    "SELECT COUNT(*)::int AS n FROM videos WHERE published_at >= NOW() - INTERVAL '14 days'"
  )
  const transcripts = await query('SELECT COUNT(*)::int AS n FROM transcript_segments')
  const channels = await query(`
    SELECT channel_name, channel_id, last_checked_at, last_video_at,
           (SELECT COUNT(*) FROM videos v WHERE v.channel_id = c.id) AS video_count
    FROM channels c
    WHERE is_active = true
    ORDER BY last_video_at DESC NULLS LAST
  `)

  console.log('videos', JSON.stringify(videos.rows[0]))
  console.log('videos_last_14d', JSON.stringify(recent.rows[0]))
  console.log('transcript_segments', JSON.stringify(transcripts.rows[0]))
  console.log('channels')
  for (const row of channels.rows) {
    console.log(
      `  ${row.channel_name}\t${row.channel_id}\tvideos=${row.video_count}\tlast_checked=${row.last_checked_at || 'never'}\tlast_video=${row.last_video_at || 'none'}`
    )
  }
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => close())
