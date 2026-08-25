#!/usr/bin/env node

/**
 * Fetch and store transcripts for videos that have none.
 *
 * Usage:
 *   npx tsx src/scripts/backfill-transcripts.ts --limit 5
 *   npx tsx src/scripts/backfill-transcripts.ts --source-id 5U-V0y-fkSw
 */

import { YouTubeClient } from '../youtube/client'
import { getYouTubeApiKey } from '@scienceviddb/gcp-utils'
import { query, close, insertTranscriptSegments } from '@scienceviddb/db'

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  if (index === -1) return undefined
  return process.argv[index + 1]
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function main() {
  const sourceId = argValue('--source-id')
  const limit = Number(argValue('--limit') || '5')

  const rows = sourceId
    ? (
        await query<{ id: string; source_id: string; title: string }>(
          `SELECT v.id, v.source_id, v.title
           FROM videos v
           WHERE v.source_id = $1`,
          [sourceId]
        )
      ).rows
    : (
        await query<{ id: string; source_id: string; title: string }>(
          `SELECT v.id, v.source_id, v.title
           FROM videos v
           WHERE NOT EXISTS (
             SELECT 1 FROM transcript_segments t WHERE t.video_id = v.id
           )
           ORDER BY v.published_at DESC
           LIMIT $1`,
          [limit]
        )
      ).rows

  console.log(`Videos missing transcripts: ${rows.length}`)
  if (rows.length === 0) return

  const apiKey = await getYouTubeApiKey()
  const client = new YouTubeClient(apiKey)

  let stored = 0
  let failed = 0
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    process.stdout.write(`\n[${i + 1}/${rows.length}] ${row.source_id}  ${row.title}\n`)
    let lastError = 'unknown error'
    let succeeded = false
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const segments = await withTimeout(
          client.fetchTranscriptWithTimestamps(row.source_id),
          60_000,
          row.source_id
        )
        await insertTranscriptSegments(
          row.id,
          segments.map((segment) => ({
            text: segment.text,
            startTime: segment.start,
            endTime: segment.start + segment.duration,
          }))
        )
        await query(`UPDATE videos SET transcript_available = true WHERE id = $1`, [row.id])
        console.log(`  stored ${segments.length} segments`)
        stored++
        succeeded = true
        break
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error)
        console.log(`  attempt ${attempt} failed: ${lastError}`)
        if (attempt < 3) await sleep(2000 * attempt)
      }
    }
    if (!succeeded) {
      console.log(`  giving up: ${lastError}`)
      failed++
    }
  }

  console.log(`\nDone. stored=${stored} failed=${failed}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => close())
