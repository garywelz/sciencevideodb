#!/usr/bin/env node

/**
 * Question-scoped video sweep (GLMP / ATAP).
 *
 *   npx tsx src/scripts/sweep-glmp-videos.ts --dry-run
 *   npx tsx src/scripts/sweep-glmp-videos.ts --config sweeps/glmp-next.json --ingest
 *   npx tsx src/scripts/sweep-glmp-videos.ts --config sweeps/atap-q1-q4.json --ingest
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { YouTubeClient, type YouTubeVideo } from '../youtube/client'
import { getYouTubeApiKey } from '@scienceviddb/gcp-utils'
import {
  close,
  createChannel,
  getChannelByChannelId,
  getVideoBySourceId,
  insertTranscriptSegments,
  query,
  upsertVideo,
} from '@scienceviddb/db'
import type { ChannelRegistry } from '@scienceviddb/shared'

type SweepConfig = {
  project: string
  tag?: string
  disciplines?: string[]
  perQuestionCap: number
  minDurationSec: number
  maxDurationSec: number
  mute: string[]
  questions: Record<
    string,
    { q: string; queries: string[]; keep: string[] }
  >
  seeds: Array<{ youtubeId: string; questionIds: string[]; note: string }>
}

type Candidate = {
  video: YouTubeVideo
  questionIds: string[]
  via: 'seed' | 'search'
  query?: string
}

const ingest = process.argv.includes('--ingest')
const seedsOnly = process.argv.includes('--seeds-only')
const dryRun = !ingest

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  if (index >= 0 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--')) {
    return process.argv[index + 1]
  }
  return undefined
}

function loadConfig(): SweepConfig {
  const here = dirname(fileURLToPath(import.meta.url))
  const requested = argValue('--config')
  const path = requested
    ? (requested.includes('/') || requested.includes('\\')
        ? requested
        : join(here, '../../', requested))
    : join(here, '../../sweeps/glmp-q1-q8.json')
  return JSON.parse(readFileSync(path, 'utf8')) as SweepConfig
}

function haystack(video: YouTubeVideo): string {
  return `${video.title}\n${video.description}\n${(video.tags || []).join(' ')}`.toLowerCase()
}

function muted(text: string, mute: string[]): string | null {
  const hit = mute.find((term) => text.includes(term.toLowerCase()))
  return hit || null
}

function kept(text: string, keep: string[]): boolean {
  return keep.some((term) => text.includes(term.toLowerCase()))
}

async function ensureChannel(
  client: YouTubeClient,
  youtubeChannelId: string,
  fallbackName: string,
  config: SweepConfig
): Promise<ChannelRegistry> {
  const info = await client.fetchChannelInfo(youtubeChannelId)
  if (info.id !== youtubeChannelId) {
    throw new Error(
      `Channel ID mismatch: search said ${youtubeChannelId}, API said ${info.id}`
    )
  }

  const existing = await getChannelByChannelId(info.id)
  if (existing) return existing

  return createChannel({
    channelId: info.id,
    channelName: info.title || fallbackName,
    channelUrl: YouTubeClient.getChannelUrl(info.id),
    source: 'youtube',
    disciplines: (config.disciplines || ['biology']) as ChannelRegistry['disciplines'],
    priority: 6,
    updateCadence: 'weekly',
    isActive: true,
    lastCheckedAt: null,
    lastVideoAt: null,
    tags: [config.tag || 'question-sweep'],
    metadata: { via: `${config.project.toLowerCase()}-video-sweep`, description: info.description || '' },
  })
}

async function ingestOne(
  client: YouTubeClient,
  video: YouTubeVideo,
  questionIds: string[],
  config: SweepConfig
): Promise<'new' | 'updated'> {
  const channel = await ensureChannel(client, video.channelId, video.channelTitle, config)
  const existing = await getVideoBySourceId(video.id, 'youtube')
  const record = YouTubeClient.convertToVideoRecord(video, channel.channelId)
  const priorMeta =
    existing?.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}
  const priorScopes = Array.isArray(
    (priorMeta as { question_scope_ids?: unknown }).question_scope_ids
  )
    ? ((priorMeta as { question_scope_ids: string[] }).question_scope_ids)
    : []
  const scopes = [...new Set([...priorScopes, ...questionIds])]

  let transcriptOk = false
  let segments: Array<{ text: string; start: number; duration: number }> = []
  try {
    segments = await client.fetchTranscriptWithTimestamps(video.id)
    transcriptOk = segments.length > 0
  } catch {
    transcriptOk = false
  }

  const saved = await upsertVideo(
    {
      ...record,
      disciplines: config.disciplines || record.disciplines || ['biology'],
      tags: [...new Set([...(record.tags || []), config.tag || 'question-sweep', ...questionIds])],
      transcriptAvailable: transcriptOk,
      embeddingId: existing?.embeddingId ?? null,
      searchIndexId: existing?.searchIndexId ?? null,
      metadata: {
        ...priorMeta,
        ...record.metadata,
        question_scope_ids: scopes,
        sweep_project: config.project,
      },
    },
    channel.id
  )

  if (transcriptOk) {
    await insertTranscriptSegments(
      saved.id,
      segments.map((segment) => ({
        text: segment.text,
        startTime: segment.start,
        endTime: segment.start + segment.duration,
      }))
    )
  }

  return existing ? 'updated' : 'new'
}

async function main() {
  const config = loadConfig()
  console.log(`Sweep ${config.project}  questions=${Object.keys(config.questions).join(',')}  cap=${config.perQuestionCap}`)
  const apiKey = await getYouTubeApiKey()
  const client = new YouTubeClient(apiKey)
  const byId = new Map<string, Candidate>()

  for (const seed of config.seeds) {
    try {
      const video = await client.fetchVideoMetadata(seed.youtubeId)
      byId.set(video.id, {
        video,
        questionIds: seed.questionIds,
        via: 'seed',
      })
      console.log(`seed  ${video.id}  ${video.title}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.log(`seed failed ${seed.youtubeId}: ${message}`)
    }
  }

  if (!seedsOnly) {
  for (const [questionId, spec] of Object.entries(config.questions)) {
    for (const queryText of spec.queries) {
      console.log(`\nsearch ${questionId}: ${queryText}`)
      const hits = await client.searchVideos(queryText, 25)
      const ids = hits.map((hit) => hit.id)
      const details = await client.fetchVideoMetadataBatch(ids)
      console.log(`  ${hits.length} search hits, ${details.length} with metadata`)
      for (const video of details) {
        const current = byId.get(video.id)
        if (current) {
          current.questionIds = [...new Set([...current.questionIds, questionId])]
          continue
        }
        byId.set(video.id, {
          video,
          questionIds: [questionId],
          via: 'search',
          query: queryText,
        })
      }
    }
  }
  }

  const accepted: Candidate[] = []
  const rejected: Array<{ id: string; title: string; reason: string }> = []
  const perQuestion = new Map<string, number>()
  const alreadyInDb = new Set<string>()
  if (ingest) {
    for (const candidate of byId.values()) {
      const existing = await getVideoBySourceId(candidate.video.id, 'youtube')
      if (existing) alreadyInDb.add(candidate.video.id)
    }
  }

  for (const candidate of byId.values()) {
    const text = haystack(candidate.video)
    const muteHit = muted(text, config.mute)
    if (muteHit) {
      rejected.push({
        id: candidate.video.id,
        title: candidate.video.title,
        reason: `mute:${muteHit}`,
      })
      continue
    }

    if (candidate.via !== 'seed') {
      const okForAny = candidate.questionIds.some((qid) =>
        kept(text, config.questions[qid].keep)
      )
      if (!okForAny) {
        rejected.push({
          id: candidate.video.id,
          title: candidate.video.title,
          reason: 'no keep-term in title/description',
        })
        continue
      }
    }

    if (
      candidate.video.duration < config.minDurationSec ||
      candidate.video.duration > config.maxDurationSec
    ) {
      rejected.push({
        id: candidate.video.id,
        title: candidate.video.title,
        reason: `duration ${candidate.video.duration}s`,
      })
      continue
    }

    const already = alreadyInDb.has(candidate.video.id)
    const room = already
      ? candidate.questionIds
      : candidate.questionIds.filter((qid) => {
          const used = perQuestion.get(qid) || 0
          return used < config.perQuestionCap
        })
    if (room.length === 0) {
      rejected.push({
        id: candidate.video.id,
        title: candidate.video.title,
        reason: 'per-question cap',
      })
      continue
    }

    candidate.questionIds = room
    if (!already) {
      for (const qid of room) {
        perQuestion.set(qid, (perQuestion.get(qid) || 0) + 1)
      }
    }
    accepted.push(candidate)
  }

  console.log('\n=== accepted ===')
  for (const candidate of accepted) {
    console.log(
      `${candidate.video.id}  [${candidate.questionIds.join(',')}]  ${candidate.via}  ${candidate.video.channelTitle}  ${candidate.video.title}`
    )
  }
  console.log(`\naccepted=${accepted.length} rejected=${rejected.length} raw=${byId.size}`)
  const rejectReasons = new Map<string, number>()
  for (const row of rejected) {
    const key = row.reason.split(':')[0]
    rejectReasons.set(key, (rejectReasons.get(key) || 0) + 1)
  }
  console.log('reject reasons', Object.fromEntries(rejectReasons))

  if (dryRun) {
    console.log('\nDry run. Pass --ingest to write Postgres.')
    return
  }

  let created = 0
  let updated = 0
  let failed = 0
  for (const candidate of accepted) {
    process.stdout.write(
      `\n${candidate.video.id}  ${candidate.video.title}\n`
    )
    try {
      const result = await ingestOne(client, candidate.video, candidate.questionIds, config)
      if (result === 'new') created++
      else updated++
      console.log(`  ${result}`)
    } catch (error) {
      failed++
      const message = error instanceof Error ? error.message : String(error)
      console.log(`  failed: ${message}`)
    }
  }
  console.log(`\nIngest done. new=${created} updated=${updated} failed=${failed}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => close())
