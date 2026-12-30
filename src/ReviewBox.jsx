import * as React from 'react'
import { bridgePost } from './texBridge.js'
import { computeUnifiedDiff, filterReviewFiles, formatChangeLocation } from './reviewDiff.js'

const { useEffect, useMemo, useState } = React

function DiffLines({ file, diff, expanded, onToggleGap, t }) {
  return (
    <>
      {diff.rows.map((row, index) => {
        if (row.k !== 'gap') {
          return (
            <div className={`dsh-texedit-diff-line ${row.k}`} key={`row-${index}`}>
              <span className="dsh-texedit-diff-no">{row.l ?? ''}</span>
              <span className="dsh-texedit-diff-no">{row.r ?? ''}</span>
              <span className="dsh-texedit-diff-mark">{row.k === 'add' ? '+' : row.k === 'del' ? '−' : ''}</span>
              <span className="dsh-texedit-diff-text">{row.t.length > 0 ? row.t : ' '}</span>
            </div>
          )
        }
        const gapKey = `${file.path}:${row.id}`
        if (expanded.has(gapKey)) {
          return row.lines.map((line, lineIndex) => (
            <div className="dsh-texedit-diff-line ctx" key={`${gapKey}-${lineIndex}`}>
              <span className="dsh-texedit-diff-no">{line.l ?? ''}</span>
              <span className="dsh-texedit-diff-no">{line.r ?? ''}</span>
              <span className="dsh-texedit-diff-mark" />
              <span className="dsh-texedit-diff-text">{line.t.length > 0 ? line.t : ' '}</span>
            </div>
          ))
        }
        return (
          <button type="button" className="dsh-texedit-diff-gap" key={gapKey} onClick={() => onToggleGap(gapKey)}>
            <span>{t('reviewUnchanged', { count: row.lines.length })}</span>
          </button>
        )
      })}
    </>
  )
}

/** Pending AI change set attached to one annotation card. */
export function ReviewBox({ annotation, projectDir, t, onDecision, busy }) {
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(() => new Set())
  const [adjusting, setAdjusting] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    setReview(null)
    setLoading(false)
    setError('')
    setOpen(false)
    setExpanded(new Set())
    setAdjusting(false)
    setNote('')
  }, [annotation.reviewId, projectDir])

  useEffect(() => {
    if (!open || !annotation.reviewId || review !== null) return undefined
    let alive = true
    setLoading(true)
    setError('')
    void bridgePost('/review-get', { projectDir, id: annotation.reviewId })
      .then(result => { if (alive) setReview(result.review) })
      .catch(reason => { if (alive) setError(String(reason?.message ?? reason)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [open, annotation.reviewId, projectDir, review])

  const summaries = useMemo(() => (Array.isArray(annotation.changes) ? annotation.changes : [])
    .filter(item => item !== null && typeof item === 'object' && typeof item.summary === 'string' && item.summary.trim().length > 0),
  [annotation.changes])
  const files = useMemo(() => filterReviewFiles(review?.files, annotation, projectDir)
    .map(file => ({ file, diff: computeUnifiedDiff(file.before, file.after, { context: 2 }) }))
    .filter(entry => entry.diff.hasChanges), [review, annotation, projectDir])

  if (!annotation.reviewId) return null
  const toggleGap = (gapKey) => {
    setExpanded(previous => {
      const next = new Set(previous)
      if (next.has(gapKey)) next.delete(gapKey)
      else next.add(gapKey)
      return next
    })
  }
  const submit = (decision) => {
    if (decision === 'adjust' && note.trim().length === 0) return
    void onDecision(annotation.id, decision, decision === 'adjust' ? note.trim() : undefined)
  }
  return (
    <div className="dsh-texedit-review">
      <div className="dsh-texedit-review-head">
        <span className="dsh-texedit-review-title">{t('reviewPending')}</span>
        <button type="button" className="dsh-texedit-status-action dsh-texedit-review-toggle"
          aria-expanded={open} onClick={() => setOpen(value => !value)}>
          {open ? t('reviewHideDiff') : t('reviewShowDiff')}
        </button>
      </div>
      {open && (
        <div className="dsh-texedit-review-details">
          {summaries.length > 0 && (
            <div className="dsh-texedit-review-summary">
              <div className="dsh-texedit-review-section-title">{t('reviewDetailsLabel')}</div>
              {summaries.map((item, index) => (
                <div className="dsh-texedit-review-summary-item" key={`summary-${index}`}>
                  <span className="dsh-texedit-review-summary-loc">{formatChangeLocation(item)}</span>
                  <div className="dsh-texedit-review-summary-text">{item.summary}</div>
                </div>
              ))}
            </div>
          )}
          {error !== '' && <div className="dsh-texedit-review-note-line" role="alert">{error}</div>}
          {error === '' && loading && review === null && <div className="dsh-texedit-review-note-line">{t('reviewLoadingDiff')}</div>}
          {files.map(({ file, diff }) => (
            <div className="dsh-texedit-review-file" key={file.path}>
              <div className="dsh-texedit-diff-head">
                <span className="dsh-texedit-diff-fname" title={file.path}>{file.path}</span>
                {file.before === null && <span className="dsh-texedit-diff-badge added">{t('reviewFileAdded')}</span>}
                {file.after === null && <span className="dsh-texedit-diff-badge deleted">{t('reviewFileDeleted')}</span>}
                <span className="dsh-texedit-diff-stat">
                  {diff.added > 0 && <span className="add">+{diff.added}</span>}
                  {diff.removed > 0 && <span className="del">−{diff.removed}</span>}
                </span>
              </div>
              <div className="dsh-texedit-diff" role="region" tabIndex={0} aria-label={file.path}>
                <DiffLines file={file} diff={diff} expanded={expanded} onToggleGap={toggleGap} t={t} />
              </div>
            </div>
          ))}
          {review !== null && files.length === 0 && (
            <div className="dsh-texedit-review-note-line">
              {summaries.length > 0 ? t('reviewSummaryOnly') : t('reviewNoDiff')}
            </div>
          )}
        </div>
      )}
      {adjusting ? (
        <div className="dsh-texedit-review-adjust">
          <textarea rows={2} value={note} placeholder={t('reviewAdjustPlaceholder')}
            aria-label={t('reviewAdjustPlaceholder')} onChange={event => setNote(event.target.value)} />
          <div className="dsh-texedit-review-actions">
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small"
              disabled={busy} onClick={() => setAdjusting(false)}>{t('reviewCancel')}</button>
            <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
              disabled={busy || note.trim().length === 0} onClick={() => submit('adjust')}>{t('reviewSubmitAdjust')}</button>
          </div>
        </div>
      ) : (
        <div className="dsh-texedit-review-actions">
          <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small"
            disabled={busy} onClick={() => setAdjusting(true)}>{t('reviewAdjust')}</button>
          <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small"
            disabled={busy} onClick={() => submit('reject')}>{t('reviewReject')}</button>
          <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
            disabled={busy} onClick={() => submit('accept')}>{t('reviewAccept')}</button>
        </div>
      )}
    </div>
  )
}
