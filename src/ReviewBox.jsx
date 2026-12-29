import * as React from 'react'
import { bridgePost } from './texBridge.js'

const { useEffect, useState } = React

/** Pending AI change set attached to one annotation card. */
export function ReviewBox({ annotation, projectDir, t, onDecision, busy }) {
  const [review, setReview] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [adjusting, setAdjusting] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!annotation.reviewId) return undefined
    let alive = true
    setReview(null)
    setError('')
    setOpen(false)
    setAdjusting(false)
    setNote('')
    void bridgePost('/review-get', { projectDir, id: annotation.reviewId })
      .then(result => { if (alive) setReview(result.review) })
      .catch(reason => { if (alive) setError(String(reason?.message ?? reason)) })
    return () => { alive = false }
  }, [annotation.reviewId, projectDir])

  if (!annotation.reviewId) return null
  const submit = (decision) => {
    if (decision === 'adjust' && note.trim().length === 0) return
    void onDecision(annotation.id, decision, decision === 'adjust' ? note.trim() : undefined)
  }
  return (
    <div className="dsh-texedit-review">
      <div className="dsh-texedit-review-head">
        <span className="dsh-texedit-review-title">{t('reviewPending')}</span>
        <button type="button" className="dsh-texedit-status-action" onClick={() => setOpen(value => !value)}>
          {open ? t('reviewHideDiff') : t('reviewShowDiff')}
        </button>
      </div>
      {error && <div className="dsh-texedit-agent-label">{error}</div>}
      {open && review && (
        <div className="dsh-texedit-review-files">
          {review.files.length === 0 && <div className="dsh-texedit-agent-label">{t('reviewNoDiff')}</div>}
          {review.files.map(file => (
            <div key={file.path} className="dsh-texedit-review-file">
              <div className="dsh-texedit-review-file-name" title={file.path}>{file.path}</div>
              <div className="dsh-texedit-review-pair">
                <div>
                  <div className="dsh-texedit-review-label">{t('reviewBefore')}</div>
                  <pre>{file.before ?? t('reviewFileAdded')}</pre>
                </div>
                <div>
                  <div className="dsh-texedit-review-label">{t('reviewAfter')}</div>
                  <pre>{file.after ?? t('reviewFileDeleted')}</pre>
                </div>
              </div>
            </div>
          ))}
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
